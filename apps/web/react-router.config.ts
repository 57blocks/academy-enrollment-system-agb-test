import type { Config } from "@react-router/dev/config";

// Client-rendered SPA (DEC-002): every page sits behind sign-in, so no SSR.
export default { ssr: false } satisfies Config;
