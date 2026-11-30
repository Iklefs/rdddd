import { defineConfig, loadEnv } from "vite";
import solid from "vite-plugin-solid";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const offline = env.VITE_RUNE_FORGE_OFFLINE === "true";
  const apiOrigin = env.VITE_SUPABASE_URL?.trim();
  if (
    !offline &&
    (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(apiOrigin ?? "") ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(
        env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
      ))
  ) {
    throw new Error(
      "Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or enable offline mode.",
    );
  }
  if (command !== "build") return { plugins: [solid()] };

  const policy = [
    "default-src 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "form-action 'none'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' data:",
    offline ? "connect-src 'none'" : `connect-src ${apiOrigin}`,
  ].join("; ");

  return {
    plugins: [
      solid(),
      {
        name: "rune-forge-content-security-policy",
        transformIndexHtml: {
          order: "pre",
          handler: () => [
            {
              tag: "meta",
              attrs: {
                "http-equiv": "Content-Security-Policy",
                content: policy,
              },
              injectTo: "head-prepend",
            },
          ],
        },
      },
    ],
  };
});
