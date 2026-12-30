import { subscribe } from "node:diagnostics_channel";
import type { IncomingMessage } from "node:http";
import { BlockList, isIPv6, type Socket } from "node:net";

// Limits per visitor need an address nobody can make up. Anyone can send an
// X-Forwarded-For header, so it only counts when our own proxy sent it.

const nearby = new BlockList();
nearby.addSubnet("127.0.0.0", 8);
nearby.addSubnet("10.0.0.0", 8);
nearby.addSubnet("172.16.0.0", 12);
nearby.addSubnet("192.168.0.0", 16);
nearby.addAddress("::1", "ipv6");
nearby.addSubnet("fc00::", 7, "ipv6");
nearby.addSubnet("fe80::", 10, "ipv6");

/** IPv4 addresses can arrive written as IPv6. */
const plain = (address: string) => address.replace(/^::ffff:(?=\d+\.)/i, "");

/**
 * A proxy connects from this computer or its network, visitors from the
 * internet. TRUST_PROXY=yes or no in .env decides it instead.
 */
export function isFromProxy(address: string, setting = process.env.TRUST_PROXY) {
  if (setting === "yes") return true;
  if (setting === "no") return false;
  return nearby.check(address, isIPv6(address) ? "ipv6" : "ipv4");
}

/** Replaces made-up addresses before Next.js reads the request. */
export function checkVisitorAddresses() {
  subscribe("http.server.request.start", (message) => {
    const { request, socket } = message as {
      request: IncomingMessage;
      socket: Socket;
    };
    const address = plain(socket.remoteAddress ?? "");
    if (address && !isFromProxy(address)) {
      request.headers["x-forwarded-for"] = address;
    }
  });
}
