export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      friend_requests: {
        Row: {
          created_at: string
          id: number
          receiver_id: string
          sender_id: string
          status: string
        }
        Insert: {
          created_at?: string
          id?: never
          receiver_id: string
          sender_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: never
          receiver_id?: string
          sender_id?: string
          status?: string
        }
        Relationships: []
      }
      friends: {
        Row: {
          created_at: string
          friend_a: string
          friend_b: string
        }
        Insert: {
          created_at?: string
          friend_a: string
          friend_b: string
        }
        Update: {
          created_at?: string
          friend_a?: string
          friend_b?: string
        }
        Relationships: []
      }
      game_actions: {
        Row: {
          action_type: string
          coord_1: string | null
          coord_2: string | null
          game_id: number
          id: number
          sequence_number: number
        }
        Insert: {
          action_type: string
          coord_1?: string | null
          coord_2?: string | null
          game_id: number
          id?: number
          sequence_number: number
        }
        Update: {
          action_type?: string
          coord_1?: string | null
          coord_2?: string | null
          game_id?: number
          id?: number
          sequence_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "game_actions_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      game_invites: {
        Row: {
          created_at: string
          game_id: number | null
          game_mode: string
          id: number
          receiver_id: string
          sender_color: string
          sender_id: string
          status: string
          time_control_ms: number | null
        }
        Insert: {
          created_at?: string
          game_id?: number | null
          game_mode?: string
          id?: number
          receiver_id: string
          sender_color?: string
          sender_id: string
          status?: string
          time_control_ms?: number | null
        }
        Update: {
          created_at?: string
          game_id?: number | null
          game_mode?: string
          id?: number
          receiver_id?: string
          sender_color?: string
          sender_id?: string
          status?: string
          time_control_ms?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "game_invites_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_invites_game_mode_fkey"
            columns: ["game_mode"]
            isOneToOne: false
            referencedRelation: "game_modes"
            referencedColumns: ["id"]
          },
        ]
      }
      game_modes: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      games: {
        Row: {
          black_player_id: string
          black_time_remaining_ms: number | null
          ended_at: string | null
          game_mode: string
          id: number
          last_move_at: string | null
          started_at: string | null
          status: string | null
          time_control_ms: number | null
          white_player_id: string
          white_time_remaining_ms: number | null
          winner_id: string | null
        }
        Insert: {
          black_player_id: string
          black_time_remaining_ms?: number | null
          ended_at?: string | null
          game_mode?: string
          id?: number
          last_move_at?: string | null
          started_at?: string | null
          status?: string | null
          time_control_ms?: number | null
          white_player_id: string
          white_time_remaining_ms?: number | null
          winner_id?: string | null
        }
        Update: {
          black_player_id?: string
          black_time_remaining_ms?: number | null
          ended_at?: string | null
          game_mode?: string
          id?: number
          last_move_at?: string | null
          started_at?: string | null
          status?: string | null
          time_control_ms?: number | null
          white_player_id?: string
          white_time_remaining_ms?: number | null
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "games_game_mode_fkey"
            columns: ["game_mode"]
            isOneToOne: false
            referencedRelation: "game_modes"
            referencedColumns: ["id"]
          },
        ]
      }
      player_ratings: {
        Row: {
          game_mode: string
          games_played: number
          losses: number
          peak_rating: number
          player_id: string
          rating: number
          updated_at: string
          wins: number
        }
        Insert: {
          game_mode: string
          games_played?: number
          losses?: number
          peak_rating?: number
          player_id: string
          rating?: number
          updated_at?: string
          wins?: number
        }
        Update: {
          game_mode?: string
          games_played?: number
          losses?: number
          peak_rating?: number
          player_id?: string
          rating?: number
          updated_at?: string
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "player_ratings_game_mode_fkey"
            columns: ["game_mode"]
            isOneToOne: false
            referencedRelation: "game_modes"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_history: {
        Row: {
          created_at: string
          game_id: number
          game_mode: string
          id: number
          opponent_id: string
          player_id: string
          rating_after: number
          rating_before: number
          rating_delta: number
          result: string
        }
        Insert: {
          created_at?: string
          game_id: number
          game_mode: string
          id?: never
          opponent_id: string
          player_id: string
          rating_after: number
          rating_before: number
          rating_delta: number
          result: string
        }
        Update: {
          created_at?: string
          game_id?: number
          game_mode?: string
          id?: never
          opponent_id?: string
          player_id?: string
          rating_after?: number
          rating_before?: number
          rating_delta?: number
          result?: string
        }
        Relationships: [
          {
            foreignKeyName: "rating_history_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_history_game_mode_fkey"
            columns: ["game_mode"]
            isOneToOne: false
            referencedRelation: "game_modes"
            referencedColumns: ["id"]
          },
        ]
      }
      user_info: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          id: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          username?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_email_by_username: { Args: { p_username: string }; Returns: string }
      update_ratings_on_game_end: {
        Args: { p_game_id: number; p_winner_id: string }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
