import React, { useState } from "react";
import { Compass, SlidersHorizontal } from "lucide-react";
import { rankMentors } from "../../shared/matching.js";
import { Avatar } from "./profiles";

const tracks = [
  {
    label: "Backend",
    domain: "Backend Engineering",
    skills: ["javascript", "node.js", "postgresql"],
  },
  {
    label: "Frontend",
    domain: "Frontend Development",
    skills: ["react", "javascript", "css"],
  },
  {
    label: "Cloud",
    domain: "Cloud Computing",
    skills: ["linux", "terraform", "postgresql"],
  },
];
const examples = ["Priya Sharma", "Daniel Kim", "Maya Patel"].map(
  (name, index) => ({
    ...tracks[index],
    name,
    user_id: index + 1,
    job: tracks[index].domain,
    interests: [],
    preferences: ["portfolio reviews"],
    experience: 7,
    capacity: 3,
    active_count: 0,
    available: true,
  }),
);

export function MatchPreview() {
  const [selected, setSelected] = useState(0);
  const track = tracks[selected];
  const mentors = rankMentors(
    { ...track, interests: [], preferences: ["portfolio reviews"] },
    examples,
  );
  return (
    <section
      className="match-preview"
      aria-label="Interactive mentor matching example"
    >
      <div className="preview-bar">
        <span>
          <Compass size={19} /> Mentor matching
        </span>
        <small>Interactive demo</small>
      </div>
      <div className="preview-body">
        <div className="preview-label">
          <SlidersHorizontal size={16} /> Choose a career track
        </div>
        <div className="track-options">
          {tracks.map((item, i) => (
            <button
              key={item.label}
              aria-pressed={selected === i}
              onClick={() => setSelected(i)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          {mentors.map((m, i) => (
            <div className="rank-row" key={m.user_id}>
              <Avatar name={m.name} />
              <div>
                <strong>{m.name}</strong>
                <small>{m.domain}</small>
              </div>
              <b>{m.score}%</b>
              {i === 0 && <p>{m.explanation}</p>}
            </div>
          ))}
        </div>
      </div>
      <footer>
        Scores use fictional profiles and the platform’s matching algorithm.
      </footer>
    </section>
  );
}
