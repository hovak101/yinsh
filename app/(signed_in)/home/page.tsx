import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Button } from "@/components/ui/button";
import { BookUser } from 'lucide-react';
import { Handshake } from 'lucide-react';

export default async function HomePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth/login');

  return (
    <div className="flex flex-col items-center justify-center h-full gap-6">
      <Button variant="outline" size="lg" asChild>
        <Link href="/friends">
          <BookUser /> Friends
        </Link>
      </Button>
      {/* <Button asChild>
        <Link href="/game/create">
          <Handshake /> Play A Friend
        </Link>
      </Button> */}
    </div>
  );
}
