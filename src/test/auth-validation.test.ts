import { describe, expect, it } from "vitest";
import { signUpSchema } from "@/lib/auth-validation";

describe("sign-up rules", () => {
  it("requires a name", () => {
    expect(signUpSchema.safeParse({ fullName: " ", email: "a@b.co", password: "longenough" }).success).toBe(false);
  });

  it("rejects passwords shorter than 8 characters", () => {
    expect(signUpSchema.safeParse({ fullName: "Priya", email: "a@b.co", password: "short12" }).success).toBe(false);
    expect(signUpSchema.safeParse({ fullName: "Priya", email: "a@b.co", password: "exactly8" }).success).toBe(true);
  });
});
