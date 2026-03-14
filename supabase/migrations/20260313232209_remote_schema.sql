


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."get_email_by_username"("p_username" "text") RETURNS "text"
    LANGUAGE "sql" SECURITY DEFINER
    AS $$
    SELECT au.email FROM auth.users au
    JOIN public.user_info ui ON ui.id = au.id
    WHERE lower(ui.username) = lower(p_username)
    LIMIT 1;
  $$;


ALTER FUNCTION "public"."get_email_by_username"("p_username" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$        
  BEGIN
    INSERT INTO public.user_info (id, username)
    VALUES (new.id, new.raw_user_meta_data->>'username')
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
  END;
  $$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."friends" (
    "friend_a" "uuid" NOT NULL,
    "friend_b" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "check_friend_order" CHECK (("friend_a" < "friend_b"))
);


ALTER TABLE "public"."friends" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."game_actions" (
    "id" integer NOT NULL,
    "game_id" integer NOT NULL,
    "sequence_number" integer NOT NULL,
    "action_type" character varying(20) NOT NULL,
    "coord_1" character varying(10),
    "coord_2" character varying(10)
);

ALTER TABLE ONLY "public"."game_actions" REPLICA IDENTITY FULL;


ALTER TABLE "public"."game_actions" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."game_actions_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."game_actions_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."game_actions_id_seq" OWNED BY "public"."game_actions"."id";



CREATE TABLE IF NOT EXISTS "public"."games" (
    "id" integer NOT NULL,
    "white_player_id" "uuid" NOT NULL,
    "black_player_id" "uuid" NOT NULL,
    "winner_id" "uuid",
    "status" character varying(20) DEFAULT 'in_progress'::character varying,
    "started_at" timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    "ended_at" timestamp with time zone
);


ALTER TABLE "public"."games" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."games_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."games_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."games_id_seq" OWNED BY "public"."games"."id";



CREATE TABLE IF NOT EXISTS "public"."user_info" (
    "id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "username" character varying NOT NULL
);


ALTER TABLE "public"."user_info" OWNER TO "postgres";


ALTER TABLE ONLY "public"."game_actions" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."game_actions_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."games" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."games_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."friends"
    ADD CONSTRAINT "friends_pkey" PRIMARY KEY ("friend_a", "friend_b");



ALTER TABLE ONLY "public"."game_actions"
    ADD CONSTRAINT "game_actions_game_id_sequence_number_key" UNIQUE ("game_id", "sequence_number");



ALTER TABLE ONLY "public"."game_actions"
    ADD CONSTRAINT "game_actions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."games"
    ADD CONSTRAINT "games_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_info"
    ADD CONSTRAINT "user_info_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_info"
    ADD CONSTRAINT "user_info_username_key" UNIQUE ("username");



CREATE INDEX "friends_friend_b_idx" ON "public"."friends" USING "btree" ("friend_b");



ALTER TABLE ONLY "public"."friends"
    ADD CONSTRAINT "friends_friend_a_fkey" FOREIGN KEY ("friend_a") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."friends"
    ADD CONSTRAINT "friends_friend_b_fkey" FOREIGN KEY ("friend_b") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."game_actions"
    ADD CONSTRAINT "game_actions_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."games"
    ADD CONSTRAINT "games_black_player_id_fkey" FOREIGN KEY ("black_player_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."games"
    ADD CONSTRAINT "games_white_player_id_fkey" FOREIGN KEY ("white_player_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."games"
    ADD CONSTRAINT "games_winner_id_fkey" FOREIGN KEY ("winner_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."user_info"
    ADD CONSTRAINT "user_info_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON UPDATE CASCADE ON DELETE CASCADE;



CREATE POLICY "Anyone can read game actions" ON "public"."game_actions" FOR SELECT USING (true);



CREATE POLICY "Anyone can read games" ON "public"."games" FOR SELECT USING (true);



CREATE POLICY "Players can only insert moves into their own
   games" ON "public"."game_actions" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."games"
  WHERE (("games"."id" = "game_actions"."game_id") AND (("games"."white_player_id" = "auth"."uid"()) OR ("games"."black_player_id" = "auth"."uid"())) AND (("games"."status")::"text" = 'pending'::"text")))));



CREATE POLICY "Usernames are public" ON "public"."user_info" FOR SELECT USING (true);



CREATE POLICY "Users can create friendships" ON "public"."friends" FOR INSERT WITH CHECK ((("auth"."uid"() = "friend_a") OR ("auth"."uid"() = "friend_b")));



CREATE POLICY "Users can delete their friendships" ON "public"."friends" FOR DELETE USING ((("auth"."uid"() = "friend_a") OR ("auth"."uid"() = "friend_b")));



CREATE POLICY "Users can insert own info" ON "public"."user_info" FOR INSERT WITH CHECK (("auth"."uid"() = "id"));



CREATE POLICY "Users can start games they are participating in" ON "public"."games" FOR INSERT WITH CHECK ((("auth"."uid"() = "white_player_id") OR ("auth"."uid"() = "black_player_id")));



CREATE POLICY "Users can view their own friendships" ON "public"."friends" FOR SELECT USING ((("auth"."uid"() = "friend_a") OR ("auth"."uid"() = "friend_b")));



ALTER TABLE "public"."friends" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."game_actions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."games" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "players_can_update_game" ON "public"."games" FOR UPDATE TO "authenticated" USING ((("auth"."uid"() = "white_player_id") OR ("auth"."uid"() = "black_player_id"))) WITH CHECK ((("auth"."uid"() = "white_player_id") OR ("auth"."uid"() = "black_player_id")));



ALTER TABLE "public"."user_info" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."game_actions";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";

























































































































































GRANT ALL ON FUNCTION "public"."get_email_by_username"("p_username" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."get_email_by_username"("p_username" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_email_by_username"("p_username" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";


















GRANT ALL ON TABLE "public"."friends" TO "anon";
GRANT ALL ON TABLE "public"."friends" TO "authenticated";
GRANT ALL ON TABLE "public"."friends" TO "service_role";



GRANT ALL ON TABLE "public"."game_actions" TO "anon";
GRANT ALL ON TABLE "public"."game_actions" TO "authenticated";
GRANT ALL ON TABLE "public"."game_actions" TO "service_role";



GRANT ALL ON SEQUENCE "public"."game_actions_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."game_actions_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."game_actions_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."games" TO "anon";
GRANT ALL ON TABLE "public"."games" TO "authenticated";
GRANT ALL ON TABLE "public"."games" TO "service_role";



GRANT ALL ON SEQUENCE "public"."games_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."games_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."games_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."user_info" TO "anon";
GRANT ALL ON TABLE "public"."user_info" TO "authenticated";
GRANT ALL ON TABLE "public"."user_info" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































drop extension if exists "pg_net";

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


