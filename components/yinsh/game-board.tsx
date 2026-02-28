'use client'
import { use } from 'react'

export default function GameBoard({
    game_info
}: {
    game_info: Promise<{ id: string }>
}) {
    const response = use(game_info);

    return (
        <div>
            {response.id}
        </div>
    )
}