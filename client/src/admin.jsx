import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Action, api, dateTime, Load, Pager, titleCase, useLoad } from "./api";
import { Empty, Heading } from "./profiles";

export function AdminStats() {
  const state = useLoad("/admin/stats");
  return (
    <>
      <Heading title="Admin overview">
        Network activity and verification at a glance.
      </Heading>
      <Load state={state}>
        {(stats) => (
          <div className="grid">
            {Object.entries(stats).map(([name, value]) => (
              <article className="card stat" key={name}>
                <strong>{value}</strong>
                <span>{titleCase(name)}</span>
              </article>
            ))}
          </div>
        )}
      </Load>
    </>
  );
}
export function AdminList({ type }) {
  const [page, setPage] = useState(1);
  const state = useLoad("/admin/" + type + "?page=" + page);
  const mutate = async (path, data) => {
    await api("/admin/" + path, "PATCH", data);
    state.reload();
  };
  return (
    <>
      <Heading
        title={
          {
            users: "Users & verification",
            content: "Content moderation",
            audit: "Audit history",
          }[type]
        }
      />
      <Load state={state}>
        {(items) => (
          <>
            {items.length ? (
              <div className="stack">
                {items.map((item) => (
                  <article className="card" key={item.id}>
                    {type === "users" && (
                      <>
                        <div className="list-row inline">
                          <div>
                            <h3>{item.name}</h3>
                            <p>
                              {item.email} · {item.role} · {item.status}
                            </p>
                            <p>
                              {[
                                item.branch,
                                item.graduation,
                                item.job,
                                item.company,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                          <span className="badge">
                            {item.role === "alumni"
                              ? item.verification
                              : item.transition || item.role}
                          </span>
                        </div>
                        {item.role !== "admin" && (
                          <div className="actions">
                            {item.role === "alumni" &&
                              (item.verification === "approved"
                                ? [["reject", "Revoke verification"]]
                                : [
                                    ["verify", "Verify alumni"],
                                    ...(item.verification === "pending"
                                      ? [["reject", "Reject"]]
                                      : []),
                                  ]
                              ).map(([action, label]) => (
                                <Action
                                  key={action}
                                  onClick={() =>
                                    mutate("users/" + item.id, { action })
                                  }
                                >
                                  {label}
                                </Action>
                              ))}
                            {item.transition === "pending" && (
                              <>
                                <Action
                                  onClick={() =>
                                    mutate("users/" + item.id, {
                                      action: "graduate",
                                    })
                                  }
                                >
                                  Approve transition
                                </Action>
                                <Action
                                  onClick={() =>
                                    mutate("users/" + item.id, {
                                      action: "deny-transition",
                                    })
                                  }
                                >
                                  Deny transition
                                </Action>
                              </>
                            )}
                            <Action
                              onClick={() =>
                                mutate("users/" + item.id, {
                                  action:
                                    item.status === "active"
                                      ? "suspend"
                                      : "activate",
                                })
                              }
                            >
                              {item.status === "active"
                                ? "Suspend"
                                : "Reactivate"}
                            </Action>
                          </div>
                        )}
                      </>
                    )}
                    {type === "content" && (
                      <>
                        <h3>
                          <Link to={"/knowledge/" + item.kind + "/" + item.id}>
                            {item.title}
                          </Link>
                        </h3>
                        <p>
                          {titleCase(item.kind)} ·{" "}
                          {item.name || "Former contributor"} ·{" "}
                          {item.hidden ? "Hidden" : "Visible"}
                        </p>
                        {item.reports.map((report, index) => (
                          <p key={index}>Report: {report}</p>
                        ))}
                        <div className="actions">
                          <Action
                            onClick={() =>
                              mutate("content/" + item.id, {
                                hidden: !item.hidden,
                              })
                            }
                          >
                            {item.hidden ? "Restore" : "Hide"}
                          </Action>
                          {!item.hidden && item.reports.length > 0 && (
                            <Action
                              onClick={() =>
                                mutate("content/" + item.id, { hidden: false })
                              }
                            >
                              Dismiss reports
                            </Action>
                          )}
                        </div>
                      </>
                    )}
                    {type === "audit" && (
                      <>
                        <h3>{titleCase(item.action)}</h3>
                        <p>
                          {item.name || "Former administrator"} · Record{" "}
                          {item.target} · {dateTime(item.created_at)}
                        </p>
                      </>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <Empty>No records on this page.</Empty>
            )}
            <Pager page={page} setPage={setPage} more={items.length === 50} />
          </>
        )}
      </Load>
    </>
  );
}
