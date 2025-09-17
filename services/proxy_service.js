import fs from "fs/promises";
import { URL } from "url";

export class ProxyService {
  constructor() {
    this.filePath = "proxies.txt";
    this.usedProxiesPath = "used_proxies.txt";
  }

  async getProxyAddress() {
    try {
      const data = await fs.readFile(this.filePath, "utf-8");
      const lines = data.split("\n").filter(line => line.trim().length > 0);

      if (lines.length === 0) {
        console.warn("❌ No proxy addresses available in the file.");
        process.exit(1);
      }

      const proxyAddress = lines[0].trim();
      await fs.writeFile(this.filePath, lines.slice(1).join("\n")); // usuń zużyty
      await fs.appendFile(this.usedProxiesPath, proxyAddress + "\n");

      console.info(`📦 Retrieved proxy address: ${proxyAddress}`);
      return proxyAddress;
    } catch (e) {
      console.error(`❌ Failed to retrieve a proxy address: ${e.message}`);
      return null;
    }
  }

  parseProxy(proxyString) {
    try {
      const proxyUrl = new URL(proxyString);
      return {
        protocol: proxyUrl.protocol.replace(":", ""), // http / https / socks5
        host: proxyUrl.hostname,
        port: proxyUrl.port,
        username: proxyUrl.username,
        password: proxyUrl.password,
      };
    } catch (e) {
      console.error(`❌ Failed to parse proxy: ${e.message}`);
      return null;
    }
  }

  async getWorkingProxy() {
    const proxyAddress = await this.getProxyAddress();
    const parsed = this.parseProxy(proxyAddress);

    if (!parsed) {
      console.warn("⚠️ Trying next proxy...");
      return this.getWorkingProxy();
    }

    return proxyAddress;
  }
}
