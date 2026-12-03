import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Every test file works in its own throw-away data folder, never in real client data. */
export function tempData() {
  const dir = mkdtempSync(join(tmpdir(), "uwe-test-"));
  process.env.UWE_DATA_DIR = dir;
  return {
    dir,
    cleanup() {
      delete process.env.UWE_DATA_DIR;
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    },
  };
}

export const minimalInput = {
  customerName: "Test Customer",
  businessName: "Test Traders",
  industryId: "general-business",
  templateId: "business-modern",
};

export const fullInput = {
  ...minimalInput,
  tagline: "Fictional test business",
  description: "A fictional business used only by the automated tests.",
  phone: "+91 00000 00000",
  whatsapp: "+91 00000 00000",
  email: "test@example.com",
  address: "1 Test Street",
  services: [{ name: "Testing", summary: "A fictional service." }],
};
