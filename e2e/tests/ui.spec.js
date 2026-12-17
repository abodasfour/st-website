const { test, expect } = require("@playwright/test");

const password = "password123";

function uniqueEmail(prefix) {
    return prefix + "-" + Date.now() + "-" + Math.floor(Math.random() * 100000) + "@example.com";
}

test.describe("Login page", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto("/login.html");
    });

    test("shows the login form and hides the error area", async ({ page }) => {
        await expect(page.locator("h1")).toHaveText("تسجيل الدخول");
        await expect(page.locator("#email")).toBeVisible();
        await expect(page.locator("#password")).toBeVisible();
        await expect(page.locator("#loginError")).toBeHidden();
    });

    test("empty form shows the required-fields error", async ({ page }) => {
        await page.locator("button.auth-submit").click();
        await expect(page.locator("#loginError")).toBeVisible();
        await expect(page.locator("#loginError")).toHaveText("يرجى تعبئة جميع الحقول المطلوبة.");
    });

    test("invalid email shows a validation error", async ({ page }) => {
        await page.locator("#email").fill("not-an-email");
        await page.locator("#password").fill(password);
        await page.locator("button.auth-submit").click();
        await expect(page.locator("#loginError")).toHaveText("يرجى إدخال بريد إلكتروني صالح.");
    });

    test("short password shows a validation error", async ({ page }) => {
        await page.locator("#email").fill("someone@example.com");
        await page.locator("#password").fill("123");
        await page.locator("button.auth-submit").click();
        await expect(page.locator("#loginError")).toHaveText("يجب أن تكون كلمة المرور 8 أحرف على الأقل.");
    });

    test("unknown account shows the server error and stays on the page", async ({ page }) => {
        await page.locator("#email").fill(uniqueEmail("nobody"));
        await page.locator("#password").fill(password);
        await page.locator("button.auth-submit").click();
        await expect(page.locator("#loginError")).toBeVisible();
        await expect(page.locator("#loginError")).toHaveText("Email or password is incorrect.");
        await expect(page).toHaveURL(/login\.html$/);
    });

    test("the register link opens the register page", async ({ page }) => {
        await page.locator("a[href='register.html']").click();
        await expect(page).toHaveURL(/register\.html$/);
        await expect(page.locator("h1")).toHaveText("إنشاء حساب");
    });
});

test.describe("Register page", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto("/register.html");
    });

    test("shows all registration fields", async ({ page }) => {
        await expect(page.locator("#full_name")).toBeVisible();
        await expect(page.locator("#email")).toBeVisible();
        await expect(page.locator("#password")).toBeVisible();
        await expect(page.locator("#confirm_password")).toBeVisible();
        await expect(page.locator("input[name='role']")).toHaveCount(2);
    });

    test("mismatched passwords show an error", async ({ page }) => {
        await page.locator("#full_name").fill("UI Student");
        await page.locator("#email").fill(uniqueEmail("mismatch"));
        await page.locator("#password").fill(password);
        await page.locator("#confirm_password").fill("different-password");
        await page.locator("input[name='role'][value='student']").check();
        await page.locator("button.auth-submit").click();
        await expect(page.locator("#registerError")).toHaveText("كلمتا المرور غير متطابقتين.");
    });

    test("missing account type shows an error", async ({ page }) => {
        await page.locator("#full_name").fill("UI Student");
        await page.locator("#email").fill(uniqueEmail("norole"));
        await page.locator("#password").fill(password);
        await page.locator("#confirm_password").fill(password);
        await page.locator("button.auth-submit").click();
        await expect(page.locator("#registerError")).toHaveText("يرجى اختيار نوع الحساب.");
    });

    test("valid registration redirects to the home page and saves the session", async ({ page }) => {
        const email = uniqueEmail("ui-register");
        await page.locator("#full_name").fill("UI Student");
        await page.locator("#email").fill(email);
        await page.locator("#password").fill(password);
        await page.locator("#confirm_password").fill(password);
        await page.locator("input[name='role'][value='student']").check();
        await page.locator("button.auth-submit").click();

        await expect(page).toHaveURL(/index\.html$/);

        const token = await page.evaluate(() => localStorage.getItem("st_token"));
        expect(token).toBeTruthy();
        const user = await page.evaluate(() => JSON.parse(localStorage.getItem("st_user")));
        expect(user.email).toBe(email);
        expect(user.role).toBe("student");
    });
});

test.describe("Login flow", () => {
    test("an existing user can log in through the UI", async ({ page, request }) => {
        const email = uniqueEmail("ui-login");

        const created = await request.post("/api/auth/register", {
            data: { full_name: "UI Login User", email: email, password: password, role: "tutor" }
        });
        expect(created.status()).toBe(201);

        await page.goto("/login.html");
        await page.locator("#email").fill(email);
        await page.locator("#password").fill(password);
        await page.locator("button.auth-submit").click();

        await expect(page).toHaveURL(/index\.html$/);

        const token = await page.evaluate(() => localStorage.getItem("st_token"));
        expect(token).toBeTruthy();
        const user = await page.evaluate(() => JSON.parse(localStorage.getItem("st_user")));
        expect(user.email).toBe(email);
        expect(user.role).toBe("tutor");
    });
});
