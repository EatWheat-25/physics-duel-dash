import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export type PlayerStats = {
  rankPoints: number;
  wins: number;
  played: number;
  winStreak: number;
};

const EMPTY: PlayerStats = { rankPoints: 0, wins: 0, played: 0, winStreak: 0 };

/**
 * The signed-in player's real numbers: rank points from `players` (set by finish_match)
 * and wins / current win streak from their finished matches. RLS limits both reads to
 * the player's own rows.
 */
export function usePlayerStats() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['player-stats', user?.id],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async (): Promise<PlayerStats> => {
      if (!user) return EMPTY;

      const [{ data: player }, { data: matches }] = await Promise.all([
        supabase.from('players').select('rank_points').eq('id', user.id).maybeSingle(),
        supabase
          .from('matches')
          .select('winner_id, created_at')
          .or(`player1_id.eq.${user.id},player2_id.eq.${user.id}`)
          .eq('status', 'finished')
          .order('created_at', { ascending: false })
          .limit(500),
      ]);

      const rows = (matches ?? []) as { winner_id: string | null }[];
      let winStreak = 0;
      for (const m of rows) {
        if (m.winner_id !== user.id) break;
        winStreak++;
      }

      return {
        rankPoints: Number((player as { rank_points?: number } | null)?.rank_points ?? 0),
        wins: rows.filter((m) => m.winner_id === user.id).length,
        played: rows.length,
        winStreak,
      };
    },
  });
}
