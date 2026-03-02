const { spawn } = require("child_process");
const fs = require("fs");

function stripProtocol(domain) {
  let urlString = domain.trim();
  if (!/^https?:\/\//i.test(urlString)) urlString = `https://${urlString}`;
  return new URL(urlString).host;
}

function getDeploymentDomain() {
  if (process.env.REPLIT_INTERNAL_APP_DOMAIN) {
    return stripProtocol(process.env.REPLIT_INTERNAL_APP_DOMAIN);
  }
  if (process.env.EXPO_PUBLIC_DOMAIN) {
    return stripProtocol(process.env.EXPO_PUBLIC_DOMAIN);
  }
  if (process.env.REPLIT_DOMAINS) {
    const first = process.env.REPLIT_DOMAINS.split(",")[0].trim();
    if (first) {
      console.log(`Using first domain from REPLIT_DOMAINS: ${first}`);
      return stripProtocol(first);
    }
  }
  if (process.env.REPLIT_DEV_DOMAIN) {
    return stripProtocol(process.env.REPLIT_DEV_DOMAIN);
  }
  console.error(
    "ERROR: No deployment domain found. Set REPLIT_INTERNAL_APP_DOMAIN, " +
      "EXPO_PUBLIC_DOMAIN, REPLIT_DOMAINS, or REPLIT_DEV_DOMAIN.",
  );
  process.exit(1);
}

function backupDist() {
  if (fs.existsSync("dist")) {
    if (fs.existsSync("dist-backup")) {
      fs.rmSync("dist-backup", { recursive: true });
    }
    fs.cpSync("dist", "dist-backup", { recursive: true });
    console.log("Backed up existing dist/");
  }
}

function restoreDist() {
  if (fs.existsSync("dist-backup")) {
    if (fs.existsSync("dist")) fs.rmSync("dist", { recursive: true });
    fs.renameSync("dist-backup", "dist");
    console.log("Restored dist/ from backup");
  }
}

async function runWebBuild(domain) {
  return new Promise((resolve, reject) => {
    console.log(`Building web app for domain: ${domain}`);

    const build = spawn(
      "npx",
      ["expo", "export", "--platform", "web", "--output-dir", "dist"],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          EXPO_PUBLIC_DOMAIN: domain,
        },
      },
    );

    build.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`expo export exited with code ${code}`));
      }
    });

    build.on("error", reject);
  });
}

async function runServerBuild() {
  return new Promise((resolve, reject) => {
    console.log("Building server bundle (esbuild CJS)...");

    if (!fs.existsSync("server_dist")) {
      fs.mkdirSync("server_dist", { recursive: true });
    }

    const build = spawn(
      "node_modules/.bin/esbuild",
      [
        "server/index.ts",
        "--bundle",
        "--platform=node",
        "--format=cjs",
        "--outfile=server_dist/server.cjs",
        "--external:fsevents",
        "--external:*.node",
      ],
      { stdio: "inherit" },
    );

    build.on("close", (code) => {
      if (code === 0) {
        console.log("Server bundle ready: server_dist/server.cjs");
        resolve();
      } else {
        reject(new Error(`esbuild server bundle exited with code ${code}`));
      }
    });

    build.on("error", reject);
  });
}

async function main() {
  console.log("Building Expo web app for deployment...");

  const domain = getDeploymentDomain();
  backupDist();

  try {
    await runWebBuild(domain);
    if (fs.existsSync("dist-backup")) {
      fs.rmSync("dist-backup", { recursive: true });
    }
    console.log("Web build complete! Deploying to: https://" + domain);
  } catch (error) {
    console.error("Web build failed:", error.message);
    restoreDist();
    console.log("Using committed dist/ as fallback.");
  }

  try {
    await runServerBuild();
  } catch (error) {
    console.error("Server bundle failed:", error.message);
    console.log("Deployment will use npm run server:build fallback.");
  }

  process.exit(0);
}

main();
