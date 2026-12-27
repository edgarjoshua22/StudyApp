import { supabase } from './supabase';

// Saves a finished quiz or guided lesson: what each concept's answer showed, then XP.
// For a path lesson one atomic RPC marks it done and pays the XP, so either both land or
// neither does. Returns { data, error }; data is the award to show.
export async function saveRun({ lessonId, classroomId, outcomes, score, total, xp }) {
  // Best-effort: an untagged or older quiz simply adds nothing here.
  if (classroomId && outcomes.length) {
    const { error } = await supabase.rpc('record_concept_results', {
      p_classroom_id: classroomId,
      p_results: outcomes,
    });
    if (error) console.warn('mastery rpc failed:', error.message);
  }
  return lessonId
    ? supabase.rpc('complete_lesson_and_award_xp', {
        p_lesson_id: lessonId,
        p_score: score,
        p_total: total,
        p_amount: xp,
      })
    : supabase.rpc('award_xp', { amount: xp });
}
