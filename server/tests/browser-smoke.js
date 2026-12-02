import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const base = process.env.BROWSER_BASE_URL || "http://localhost:5173";
const password = process.env.DEMO_PASSWORD;
if (!password)
  throw new Error("Set DEMO_PASSWORD to the password used by npm run seed");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const email = "student-" + randomUUID() + "@example.com";
const requester = "Browser Student";
async function login(context, address) {
  const page = await context.newPage();
  await page.goto(base + "/login");
  await page.getByLabel("Email address").fill(address);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByRole("heading", {
      name: address.startsWith("admin@") ? "Admin overview" : "Overview",
      exact: true,
    })
    .waitFor();
  return page;
}
try {
  const studentContext = await browser.newContext({
    viewport: { width: 390, height: 840 },
  });
  const student = await studentContext.newPage();
  await student.goto(base);
  await student.getByRole("link", { name: "Join the network" }).click();
  await student.getByLabel("Full name").fill(requester);
  await student.getByLabel("Email address").fill(email);
  await student.getByLabel("Password").fill(password);
  await student.getByRole("button", { name: "Create account" }).click();
  await student
    .getByRole("heading", { name: "Overview", exact: true })
    .waitFor();
  await student.getByRole("button", { name: "Open menu" }).click();
  await student.getByRole("link", { name: "My profile" }).click();
  await student
    .getByLabel("Skills (comma-separated)")
    .fill("JavaScript, Node.js, PostgreSQL");
  await student
    .getByLabel("Preferred or professional domain")
    .fill("Backend Engineering");
  await student
    .getByLabel("Graduation year")
    .fill(String(new Date().getUTCFullYear()));
  await student.getByRole("button", { name: "Save", exact: true }).click();
  await student
    .getByText("Your previous profile versions will appear here.")
    .waitFor({ state: "hidden" });
  await student.getByRole("button", { name: "Open menu" }).click();
  await student
    .getByRole("link", { name: "Mentor matches", exact: true })
    .click();
  await student
    .locator("article")
    .filter({ hasText: "Priya Sharma" })
    .getByRole("link", { name: "View profile" })
    .click();
  await student
    .getByLabel("What would you like guidance on?")
    .fill("Please review my database design.");
  await student.getByRole("button", { name: "Send request" }).click();
  await student
    .getByRole("link", { name: "Request sent. View your requests." })
    .waitFor();

  const alumniContext = await browser.newContext();
  const alumni = await login(alumniContext, "alumni@alumniconnect.example");
  await alumni.getByRole("link", { name: "Mentorship", exact: true }).click();
  await alumni.getByRole("link", { name: new RegExp(requester) }).click();
  await alumni.getByRole("button", { name: "Accept request" }).click();
  await alumni.getByText("Accepted", { exact: true }).waitFor();
  await alumni.getByLabel("New learning task").fill("Review SQL indexes");
  await alumni.getByRole("button", { name: "Assign task" }).click();
  await alumni.getByText("Review SQL indexes", { exact: true }).waitFor();

  await student
    .getByRole("link", { name: "Request sent. View your requests." })
    .click();
  await student.getByRole("link", { name: /Priya Sharma/ }).click();
  await student
    .getByRole("button", { name: "Book", exact: true })
    .first()
    .click();
  await student.getByText("Scheduled", { exact: true }).waitFor();
  await student
    .getByLabel("Message", { exact: true })
    .fill("My first draft is ready.");
  await student.getByRole("button", { name: "Send message" }).click();
  await student.getByText("My first draft is ready.").waitFor();
  await student.getByRole("button", { name: "Mark complete" }).click();
  await student.getByText("1 of 1 complete").waitFor();
  await alumni.getByRole("button", { name: "Refresh" }).click();
  await alumni.getByText("My first draft is ready.").waitFor();

  await student.getByRole("button", { name: "Open menu" }).click();
  await student.getByRole("link", { name: "Technology bulletin" }).click();
  await student.getByLabel("Search", { exact: true }).fill("interviews");
  await student.getByRole("button", { name: "Search", exact: true }).click();
  await student
    .getByRole("link", { name: "How I prepare for backend interviews" })
    .click();
  await student.getByRole("button", { name: "Bookmark", exact: true }).click();
  await student.getByRole("button", { name: "Remove bookmark" }).waitFor();

  const admin = await login(
    await browser.newContext(),
    "admin@alumniconnect.example",
  );
  await admin.getByRole("heading", { name: "Admin overview" }).waitFor();
  await admin.getByRole("link", { name: "Users & verification" }).click();
  const pending = admin.locator("article").filter({ hasText: "Nina Bose" });
  await pending.getByRole("button", { name: "Verify alumni" }).click();
  await pending.getByText("approved", { exact: true }).waitFor();
  assert.equal(
    await student
      .locator("body")
      .evaluate((node) => node.scrollWidth <= window.innerWidth),
    true,
  );
  if (process.env.AC_SCREENSHOT_DIR) {
    await alumni.goto(base + "/dashboard");
    await alumni.getByRole("heading", { name: "Welcome, Priya." }).waitFor();
    await alumni.screenshot({
      path: process.env.AC_SCREENSHOT_DIR + "/alumni-dashboard.png",
      fullPage: true,
    });
  }
  console.log(
    "Browser smoke passed (mobile student, desktop alumni and administrator)",
  );
} finally {
  await browser.close();
}
