const words = (value) =>
  new Set(
    (Array.isArray(value) ? value : (value || "").split(/[^\p{L}\p{N}+#.]+/u))
      .filter((item) => typeof item === "string")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );

function similarity(left, right) {
  const a = words(left);
  const b = words(right);
  const common = [...a].filter((word) => b.has(word));
  return { common, score: common.length / (new Set([...a, ...b]).size || 1) };
}

export function rankMentors(student, mentors) {
  return mentors
    .filter(
      (mentor) => mentor.available && mentor.active_count < mentor.capacity,
    )
    .map((mentor) => {
      const skills = similarity(student.skills, mentor.skills);
      const domain = similarity(
        [student.domain, ...words(student.goal), ...(student.interests || [])],
        [mentor.domain, ...words(mentor.job), ...(mentor.interests || [])],
      );
      const preferences = similarity(student.preferences, mentor.preferences);
      const experience =
        Math.min((mentor.experience || 0) / 10, 1) *
        (domain.score || skills.score);
      const score = Math.round(
        100 *
          (0.4 * skills.score +
            0.3 * domain.score +
            0.2 * experience +
            0.1 * preferences.score),
      );
      const reasons = [
        skills.common.length && "Shared skills: " + skills.common.join(", "),
        domain.common.length && "Career alignment: " + domain.common.join(", "),
        experience > 0 &&
          mentor.experience + " years of professional experience",
        preferences.common.length &&
          "Shared preferences: " + preferences.common.join(", "),
      ].filter(Boolean);
      return {
        ...mentor,
        score,
        explanation:
          reasons.join(". ") ||
          "Available mentor. Add more profile details to refine your matches.",
      };
    })
    .sort((a, b) => b.score - a.score || a.user_id - b.user_id);
}
