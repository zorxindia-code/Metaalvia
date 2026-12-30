/** Next.js runs this once, before the server takes its first request. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { checkVisitorAddresses } = await import("./lib/visitor-address");
    checkVisitorAddresses();
  }
}
