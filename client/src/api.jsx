import React, { useCallback, useEffect, useState } from "react";

let token = sessionStorage.getItem("alumni-token");
export const setToken = (value) => {
  token = value;
  if (value) sessionStorage.setItem("alumni-token", value);
  else sessionStorage.removeItem("alumni-token");
};
export async function api(path, method = "GET", data) {
  const base = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(data ? { "Content-Type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (response.status === 204) return;
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`The server could not complete this request (HTTP ${response.status}). Please try again.`);
  }
  if (!response.ok) throw new Error(result.error || "Request failed");
  return result;
}
export function useLoad(path) {
  const [state, set] = useState({});
  const [revision, update] = useState(0);
  const reload = useCallback(() => update((v) => v + 1), []);
  useEffect(() => {
    let active = true;
    set((previous) =>
      previous.path === path ? { ...previous, error: null } : { path },
    );
    if (path)
      api(path)
        .then((data) => active && set({ path, data }))
        .catch((error) => active && set({ path, error: error.message }));
    return () => {
      active = false;
    };
  }, [path, revision]);
  return { ...(state.path === path ? state : {}), reload };
}
export function Notice({ error }) {
  return error ? (
    <p className="notice" role="alert">
      {error}
    </p>
  ) : null;
}
export function Load({ state, children }) {
  if (state.error)
    return (
      <>
        <Notice error={state.error} />
        <button onClick={state.reload}>Try again</button>
      </>
    );
  if (state.data === undefined)
    return (
      <p className="empty" role="status">
        Loading…
      </p>
    );
  return children(state.data);
}
export function Form({
  children,
  onSubmit,
  label = "Save",
  className = "",
  onDone,
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <form
      className={className}
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        setError("");
        setBusy(true);
        setSaved(false);
        try {
          await onSubmit(Object.fromEntries(new FormData(form)));
          setSaved(true);
          onDone?.(form);
        } catch (error) {
          setError(error.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      <Notice error={error} />
      {saved && <small role="status">Saved.</small>}
      <button className="primary" disabled={busy}>
        {busy ? "Saving…" : label}
      </button>
    </form>
  );
}
export function Action({ children, onClick, className = "" }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <span className="action">
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await onClick();
          } catch (error) {
            setError(error.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Working…" : children}
      </button>
      <Notice error={error} />
    </span>
  );
}
export function Field({
  name,
  label,
  value = "",
  type = "text",
  required = false,
  options,
  area = false,
  ...props
}) {
  return (
    <label>
      {label}
      {options ? (
        <select name={name} defaultValue={value} required={required} {...props}>
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : area ? (
        <textarea
          name={name}
          defaultValue={value}
          required={required}
          {...props}
        />
      ) : (
        <input
          name={name}
          type={type}
          defaultValue={value ?? ""}
          required={required}
          {...props}
        />
      )}
    </label>
  );
}
export function Pager({ page, setPage, more }) {
  return (
    <div className="actions">
      <button disabled={page === 1} onClick={() => setPage(page - 1)}>
        Previous
      </button>
      <span>Page {page}</span>
      <button disabled={!more} onClick={() => setPage(page + 1)}>
        Next
      </button>
    </div>
  );
}
export const titleCase = (value) =>
  value.replaceAll("_", " ").replace(/^./, (s) => s.toUpperCase());
export const dateTime = (value) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
export const split = (value) =>
  (value || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
