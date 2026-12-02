import React from "react";
import { Link, useParams } from "react-router-dom";
import {
  Action,
  api,
  dateTime,
  Field,
  Form,
  Load,
  titleCase,
  useLoad,
} from "./api";
import { Empty, Heading } from "./profiles";

export function Mentorship({ user }) {
  const state = useLoad("/mentorship");
  return (
    <>
      <Heading title="Mentorship">
        Manage requests, meetings, messages, and learning tasks.
      </Heading>
      <Load state={state}>
        {(items) =>
          items.length ? (
            <div className="stack">
              {items.map((item) => (
                <Link
                  className="card list-row"
                  to={"/mentorship/" + item.id}
                  key={item.id}
                >
                  <div>
                    <h3>
                      {user.id === item.student
                        ? item.mentor_name
                        : item.student_name}
                    </h3>
                    <p>{item.note}</p>
                  </div>
                  <span className="badge">{titleCase(item.status)}</span>
                </Link>
              ))}
            </div>
          ) : (
            <Empty>
              No mentorship requests yet.{" "}
              {user.role === "student" && (
                <Link to="/alumni">Explore alumni</Link>
              )}
            </Empty>
          )
        }
      </Load>
    </>
  );
}
export function Availability() {
  const state = useLoad("/mentorship/availability");
  return (
    <>
      <Heading title="Availability">
        Offer time slots for students with accepted mentorship requests.
      </Heading>
      <div className="split">
        <section className="card">
          <h2>Publish a slot</h2>
          <Form
            label="Publish slot"
            onDone={(f) => f.reset()}
            onSubmit={async (data) => {
              await api("/mentorship/availability", "POST", {
                startsAt: new Date(data.startsAt).toISOString(),
              });
              state.reload();
            }}
          >
            <Field
              name="startsAt"
              label="Start time (local time)"
              type="datetime-local"
              required
            />
          </Form>
        </section>
        <section className="card">
          <h2>Your slots</h2>
          <Load state={state}>
            {(slots) =>
              slots.length ? (
                slots.map((slot) => (
                  <div key={slot.id} className="list-row inline">
                    <span>
                      {dateTime(slot.starts_at)} · {slot.status || "Open"}
                    </span>
                    {!slot.status && (
                      <Action
                        onClick={async () => {
                          await api(
                            "/mentorship/availability/" + slot.id,
                            "DELETE",
                          );
                          state.reload();
                        }}
                      >
                        Remove
                      </Action>
                    )}
                  </div>
                ))
              ) : (
                <Empty>No slots published.</Empty>
              )
            }
          </Load>
        </section>
      </div>
    </>
  );
}
export function MentorshipDetails({ user }) {
  const { id } = useParams();
  const base = "/mentorship/" + id;
  const state = useLoad(base);
  const mutate = async (path, method, data) => {
    await api(base + path, method, data);
    state.reload();
  };
  return (
    <Load state={state}>
      {({ item, sessions, slots, messages, tasks }) => {
        const mentor = item.mentor === user.id;
        const connected = [
          "accepted",
          "scheduled",
          "completed",
          "cancelled",
        ].includes(item.status);
        const writable = connected && item.status !== "cancelled";
        const statuses = {
          pending: ["accepted", "rejected"],
          accepted: ["cancelled"],
          scheduled: ["completed", "cancelled"],
        };
        const labels = {
          accepted: "Accept request",
          rejected: "Reject request",
          completed: "Complete session",
          cancelled: "Cancel mentorship",
        };
        return (
          <>
            <Heading title="Mentorship workspace">{item.note}</Heading>
            <div className="actions">
              <span className="badge">{titleCase(item.status)}</span>
              {mentor &&
                statuses[item.status]?.map((status) => (
                  <Action
                    key={status}
                    onClick={() => mutate("", "PATCH", { status })}
                  >
                    {labels[status]}
                  </Action>
                ))}
            </div>
            {connected && (
              <div className="split">
                <div className="stack">
                  <section className="card">
                    <h2>Sessions</h2>
                    {sessions.map((s) => (
                      <p key={s.id}>
                        {dateTime(s.starts_at)} · {titleCase(s.status)}
                      </p>
                    ))}
                    {item.status === "accepted" &&
                      !mentor &&
                      (slots.length ? (
                        slots.map((slot) => (
                          <div key={slot.id} className="list-row inline">
                            <span>{dateTime(slot.starts_at)}</span>
                            <Action
                              onClick={() =>
                                mutate("/sessions", "POST", { slotId: slot.id })
                              }
                            >
                              Book
                            </Action>
                          </div>
                        ))
                      ) : (
                        <Empty>No bookable slots. Check again later.</Empty>
                      ))}
                    {item.status === "accepted" && mentor && (
                      <Link to="/availability">Manage availability</Link>
                    )}
                  </section>
                  <section className="card">
                    <div className="list-row inline">
                      <h2>Private messages</h2>
                      <button onClick={state.reload}>Refresh</button>
                    </div>
                    <div className="messages">
                      {messages.length ? (
                        messages.map((message) => (
                          <div
                            key={message.id}
                            className={
                              "bubble " +
                              (message.sender === user.id ? "mine" : "")
                            }
                          >
                            <p>{message.body}</p>
                            <small>{dateTime(message.created_at)}</small>
                          </div>
                        ))
                      ) : (
                        <Empty>No messages yet.</Empty>
                      )}
                    </div>
                    {writable && (
                      <Form
                        label="Send message"
                        onDone={(f) => f.reset()}
                        onSubmit={(data) => mutate("/messages", "POST", data)}
                      >
                        <Field
                          label="Message"
                          name="message"
                          area
                          required
                          maxLength={2000}
                        />
                      </Form>
                    )}
                  </section>
                </div>
                <section className="card">
                  <h2>Learning progress</h2>
                  {tasks.length ? (
                    <p>
                      {tasks.filter((task) => task.done).length} of{" "}
                      {tasks.length} complete
                    </p>
                  ) : (
                    <Empty>No learning tasks yet.</Empty>
                  )}
                  {tasks.map((task) => (
                    <div className="task" key={task.id}>
                      <h3>{task.title}</h3>
                      <span className="badge">
                        {task.done ? "Complete" : "To do"}
                      </span>
                      {writable && !mentor && (
                        <Action
                          onClick={() =>
                            mutate("/tasks/" + task.id, "PATCH", {
                              done: !task.done,
                            })
                          }
                        >
                          {task.done ? "Mark to do" : "Mark complete"}
                        </Action>
                      )}
                      {writable && mentor ? (
                        <Form
                          label="Save feedback"
                          onSubmit={(data) =>
                            mutate("/tasks/" + task.id, "PATCH", data)
                          }
                        >
                          <Field
                            name="feedback"
                            label="Feedback"
                            value={task.feedback}
                            area
                            maxLength={1200}
                          />
                        </Form>
                      ) : (
                        task.feedback && <p>{task.feedback}</p>
                      )}
                    </div>
                  ))}
                  {writable && mentor && (
                    <Form
                      label="Assign task"
                      onDone={(f) => f.reset()}
                      onSubmit={(data) => mutate("/tasks", "POST", data)}
                    >
                      <Field
                        name="title"
                        label="New learning task"
                        required
                        maxLength={300}
                      />
                    </Form>
                  )}
                </section>
              </div>
            )}
          </>
        );
      }}
    </Load>
  );
}
