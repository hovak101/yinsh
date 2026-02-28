import { Suspense } from 'react'
import GameBoard from '@/components/yinsh/game-board'

export default function GamePage({ 
    params 
}: { 
    params: Promise<{id: string }> 
}) {
    
    return (
        <div>
            <Suspense fallback={<div>Loading...</div>}>
                <GameBoard game_info={params}/>
            </Suspense>
        </div>
    )
}