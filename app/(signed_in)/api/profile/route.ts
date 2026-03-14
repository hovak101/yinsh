import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json() as {
    display_name?: string;
    bio?: string;
    avatar_url?: string;
  };

  // Validate fields
  if (body.display_name !== undefined && body.display_name.length > 50) {
    return Response.json({ error: 'Display name must be 50 characters or less' }, { status: 400 });
  }
  if (body.bio !== undefined && body.bio.length > 300) {
    return Response.json({ error: 'Bio must be 300 characters or less' }, { status: 400 });
  }

  const updates: Record<string, string | null> = {};
  if (body.display_name !== undefined) updates.display_name = body.display_name || null;
  if (body.bio !== undefined) updates.bio = body.bio || null;
  if (body.avatar_url !== undefined) updates.avatar_url = body.avatar_url || null;

  if (Object.keys(updates).length === 0) {
    return Response.json({ error: 'No fields to update' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('user_info')
    .update(updates)
    .eq('id', user.id)
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ profile: data });
}
