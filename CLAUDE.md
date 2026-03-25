# Yinsh Online
This is a web app for the boardgame Yinsh. Ultimately, its purpose and design is similar to what chess.com is for chess. 

## Current Sprint
I want to implement a complete yinsh website for experienced players who want to play their friends and see everyones Elo. At the end of this sprint, users ought to be able to do the following:

0) Dashboard with profile pic and username at the top, friends button to go to friends page, 
Search to search for players
1) Profiles for every user, where the following info can be found:
    - profile picture
    - username
    - bio
    - elo
    - game history
2) Ability to search playerbase and click on searched players to view profile. Also, the ability to send friend request.
3) Friends list where you can invite friends to play a game. Also, should be friend requests subsection apparent here where users can accept or reject friend requests
4) Nice and fun-to-use interactive game board and pieces and yinsh functionality.
5) games with time limits
6) proper game requests(i.e. when a user chooses to create a game it gets created, the other user doesn't need to accept.)

## Not Developing For This Sprint
1) A landing page which explains in a nice, very simple, and interactive board game way on how to play the game, as well as the featuers available for this spring (playing with friends and getting an elo)

## General Aesthetic
1) I want this website to be as dense and concise as possible. That is, I don't want any nonsense feature lists on the landing page or unnecessary white space. I want functionality to be robust. 
2) I would like a bubbly aesthetic to the buttons and tables and stuff in this game, but a sharp, polygonal background and imagery for the icons, text, and animations. Please primarily use the colors defined in globals.css for the color classes(like primary,secondary, white player, black player, etc.) and use those classes with tailwindcss styling. 
3) The background for every page will be wood, but the actuall ui elements will have a modern background behind them (like white rectangle with curved edges, and the like).

## Development Guidelines
1) Next.js (latest)
    - STRICT RULE: We are using the Next.js App Router (`app/` directory), NOT the Pages Router.
    - NEVER use `getServerSideProps` or `getStaticProps`. 
    - Use React Server Components by default. Only use `"use client"` when hooks or interactivity are required.
    - When in doubt about routing, data fetching, or server actions, fetch and read: https://nextjs.org/docs/app 
    - the file for handling auth routing and stuff is called proxy.ts, not middleware.ts

2) Tailwind CSS (v3.4) & Styling
    - We use Tailwind CSS v3.4.
    - We are using shadcn for accessible components.
    - Documentation reference: https://v3.tailwindcss.com/

3) Supabase database
    - when you want to make a change to the database, do the following:
        - run `npx supabase migration new <descriptive_name>`
        - write the necessary SQL DDL (tables, policies, functions) directly into the newly generated .sql file inside the `supabase/migrations/` directory.
        - run `npx supabase db push`
        - finally, update types with `npx supabase gen types typescript --project-id xbrvpsjdcvjzwfafchnh > types/database.types.ts`

4) Use modular components when you plan to build something and note them down in this file CLAUDE.md
    - for example, when I ask you to revamp the chess board react component, I want you to make it such that the chess board component can be used for viewing a board history and for the interactive demo for the landing page, etc, and for the live game itself, etc..

5) Realtime / Live Events
    - Use Supabase Realtime `postgres_changes` for all live features (friend requests, game invites, game moves, etc.).
    - Tables that need live updates must be added to the `supabase_realtime` publication via migration (`ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."<table>";`).
    - Pattern: Server component fetches initial data → passes to a client wrapper component → client wrapper subscribes to realtime channels and manages local state → passes state + callbacks down to presentational child components.
    - Existing example: `components/yinsh/game-board.tsx` subscribes to `game_actions` INSERT events.
    - Each realtime wrapper should subscribe on mount and clean up via `supabase.removeChannel(channel)` on unmount.
    - Future live features (game invites, chat, etc.) should follow this same pattern, adding `.on('postgres_changes', ...)` calls to existing or new channels as needed.
