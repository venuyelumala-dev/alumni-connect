import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const origin = new URL(process.env.BROWSER_BASE_URL).origin;
const email = "auth-smoke-" + randomUUID() + "@example.invalid";
const password = randomBytes(24).toString("hex");
const binary = process.env.CHROMIUM_PATH || await (await import("@sparticuz/chromium")).default.executablePath();
const browser = await chromium.launch({executablePath:binary,args:["--no-sandbox","--disable-dev-shm-usage","--no-zygote"]});
let token;
try {
  const page = await browser.newPage();
  await page.goto(origin);
  await page.getByRole("button", { name: "Cloud", exact: true }).click();
  await page.locator(".rank-row").first().getByText("Maya Patel").waitFor();
  await page.getByRole("button", { name: "Frontend", exact: true }).click();
  await page.locator(".rank-row").first().getByText("Daniel Kim").waitFor();
  await page.goto(origin + "/register");
  await page.getByLabel("Full name").fill("Authentication Test");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  const created = page.waitForResponse(r=>r.url()===origin+"/api/auth/register" && r.request().method()==="POST");
  await page.getByRole("button",{name:"Create account"}).click();
  const response = await created;
  assert.equal(response.status(),201);
  token=(await response.json()).token;
  await page.getByRole("heading",{name:"Overview",exact:true}).waitFor();
  await page.getByRole("button",{name:"Sign out"}).click();
  await page.goto(origin+"/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill("incorrect-test-password");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.getByText("Invalid email or password",{exact:true}).waitFor();
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.getByRole("heading",{name:"Overview",exact:true}).waitFor();
  await page.getByRole("heading",{name:"Your mentor matches"}).waitFor();
  await page.reload();
  await page.getByRole("heading",{name:"Overview",exact:true}).waitFor();
  const checks=["/alumni/recommendations","/knowledge/resource?q=postgresql&page=1","/mentorship"];
  for(const path of checks){
    const r=await fetch(origin+"/api"+path,{headers:{Authorization:"Bearer "+token}});
    assert.equal(r.status,200);
    await r.json();
  }
  console.log("LIVE_AUTH_PASS registration, invalid password, successful login, session reload, nested authenticated routes");
} finally {
  await browser.close();
  if(token){
    const r=await fetch(origin+"/api/me",{method:"DELETE",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({password,retainContent:false})});
    assert.equal(r.status,204);
    console.log("LIVE_AUTH_CLEANUP_PASS");
  }
}
