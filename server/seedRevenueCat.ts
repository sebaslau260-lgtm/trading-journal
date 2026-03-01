import { getUncachableRevenueCatClient } from "./revenueCatClient";
import {
  listProjects, createProject,
  listApps, createApp, listAppPublicApiKeys,
  listProducts, createProduct,
  listEntitlements, createEntitlement, attachProductsToEntitlement,
  listOfferings, createOffering, updateOffering,
  listPackages, createPackages, attachProductsToPackage,
  type App, type Product, type Project, type Entitlement, type Offering, type Package, type CreateProductData,
} from "replit-revenuecat-v2";

const PROJECT_NAME = "Trade Daily";

const ENTITLEMENT_IDENTIFIER = "trade_daily_pro";
const ENTITLEMENT_DISPLAY_NAME = "Trade Daily Pro";

const OFFERING_IDENTIFIER = "default";
const OFFERING_DISPLAY_NAME = "Default Offering";

const PRODUCTS = [
  {
    identifier: "trade_daily_pro_monthly",
    playStoreIdentifier: "trade_daily_pro_monthly:monthly",
    displayName: "Trade Daily Pro Monthly",
    title: "Trade Daily Pro Monthly",
    duration: "P1M" as const,
    packageLookupKey: "$rc_monthly",
    packageDisplayName: "Monthly",
    prices: [{ amount_micros: 10000000, currency: "USD" }],
  },
  {
    identifier: "trade_daily_pro_annual",
    playStoreIdentifier: "trade_daily_pro_annual:annual",
    displayName: "Trade Daily Pro Annual",
    title: "Trade Daily Pro Annual",
    duration: "P1Y" as const,
    packageLookupKey: "$rc_annual",
    packageDisplayName: "Annual",
    prices: [{ amount_micros: 75000000, currency: "USD" }],
  },
];

const APP_STORE_BUNDLE_ID = "com.tradedaily.app";
const PLAY_STORE_PACKAGE_NAME = "com.tradedaily.app";

type TestStorePricesResponse = { object: string; prices: { amount_micros: number; currency: string }[] };

async function ensureProductForApp(
  client: any,
  projectId: string,
  existingProducts: any[],
  targetApp: App,
  label: string,
  productIdentifier: string,
  isTestStore: boolean,
  displayName: string,
  title: string,
  duration: "P1M" | "P1Y"
): Promise<Product> {
  const existing = existingProducts.find(p => p.store_identifier === productIdentifier && p.app_id === targetApp.id);
  if (existing) {
    console.log(`${label} product already exists: ${existing.id}`);
    return existing;
  }

  const body: CreateProductData["body"] = {
    store_identifier: productIdentifier,
    app_id: targetApp.id,
    type: "subscription",
    display_name: displayName,
  };
  if (isTestStore) {
    body.subscription = { duration };
    body.title = title;
  }

  const { data, error } = await createProduct({ client, path: { project_id: projectId }, body });
  if (error) throw new Error(`Failed to create ${label} product: ${JSON.stringify(error)}`);
  console.log(`Created ${label} product: ${data.id}`);
  return data;
}

async function seed() {
  const client = await getUncachableRevenueCatClient();

  // 1. Project
  let project: Project;
  const { data: projects, error: listProjErr } = await listProjects({ client, query: { limit: 20 } });
  if (listProjErr) throw new Error("Failed to list projects");
  const existing = projects.items?.find(p => p.name === PROJECT_NAME);
  if (existing) {
    project = existing;
    console.log("Project found:", project.id);
  } else {
    const { data, error } = await createProject({ client, body: { name: PROJECT_NAME } });
    if (error) throw new Error("Failed to create project");
    project = data;
    console.log("Created project:", project.id);
  }

  // 2. Apps
  const { data: apps, error: listAppsErr } = await listApps({ client, path: { project_id: project.id }, query: { limit: 20 } });
  if (listAppsErr || !apps?.items?.length) throw new Error("No apps found");

  let testApp = apps.items.find(a => a.type === "test_store");
  let iosApp = apps.items.find(a => a.type === "app_store");
  let androidApp = apps.items.find(a => a.type === "play_store");

  if (!testApp) throw new Error("Test store app not found");
  console.log("Test store app:", testApp.id);

  if (!iosApp) {
    const { data, error } = await createApp({ client, path: { project_id: project.id }, body: { name: "Trade Daily iOS", type: "app_store", app_store: { bundle_id: APP_STORE_BUNDLE_ID } } });
    if (error) throw new Error("Failed to create iOS app");
    iosApp = data;
    console.log("Created iOS app:", iosApp.id);
  } else {
    console.log("iOS app found:", iosApp.id);
  }

  if (!androidApp) {
    const { data, error } = await createApp({ client, path: { project_id: project.id }, body: { name: "Trade Daily Android", type: "play_store", play_store: { package_name: PLAY_STORE_PACKAGE_NAME } } });
    if (error) throw new Error("Failed to create Android app");
    androidApp = data;
    console.log("Created Android app:", androidApp.id);
  } else {
    console.log("Android app found:", androidApp.id);
  }

  // 3. Products
  const { data: existingProds, error: listProdsErr } = await listProducts({ client, path: { project_id: project.id }, query: { limit: 100 } });
  if (listProdsErr) throw new Error("Failed to list products");

  // 4. Entitlement
  const { data: entitlements, error: listEntErr } = await listEntitlements({ client, path: { project_id: project.id }, query: { limit: 20 } });
  if (listEntErr) throw new Error("Failed to list entitlements");
  let entitlement: Entitlement;
  const existingEnt = entitlements.items?.find(e => e.lookup_key === ENTITLEMENT_IDENTIFIER);
  if (existingEnt) {
    entitlement = existingEnt;
    console.log("Entitlement found:", entitlement.id);
  } else {
    const { data, error } = await createEntitlement({ client, path: { project_id: project.id }, body: { lookup_key: ENTITLEMENT_IDENTIFIER, display_name: ENTITLEMENT_DISPLAY_NAME } });
    if (error) throw new Error("Failed to create entitlement");
    entitlement = data;
    console.log("Created entitlement:", entitlement.id);
  }

  // 5. Offering
  const { data: offerings, error: listOffErr } = await listOfferings({ client, path: { project_id: project.id }, query: { limit: 20 } });
  if (listOffErr) throw new Error("Failed to list offerings");
  let offering: Offering;
  const existingOff = offerings.items?.find(o => o.lookup_key === OFFERING_IDENTIFIER);
  if (existingOff) {
    offering = existingOff;
    console.log("Offering found:", offering.id);
  } else {
    const { data, error } = await createOffering({ client, path: { project_id: project.id }, body: { lookup_key: OFFERING_IDENTIFIER, display_name: OFFERING_DISPLAY_NAME } });
    if (error) throw new Error("Failed to create offering");
    offering = data;
    console.log("Created offering:", offering.id);
  }
  if (!offering.is_current) {
    await updateOffering({ client, path: { project_id: project.id, offering_id: offering.id }, body: { is_current: true } });
    console.log("Set offering as current");
  }

  const { data: existingPkgs, error: listPkgsErr } = await listPackages({ client, path: { project_id: project.id, offering_id: offering.id }, query: { limit: 20 } });
  if (listPkgsErr) throw new Error("Failed to list packages");

  // 6. For each plan (monthly + annual)
  for (const plan of PRODUCTS) {
    console.log(`\n--- Processing ${plan.displayName} ---`);

    const testProd = await ensureProductForApp(client, project.id, existingProds.items ?? [], testApp, "Test Store", plan.identifier, true, plan.displayName, plan.title, plan.duration);
    const iosProd = await ensureProductForApp(client, project.id, existingProds.items ?? [], iosApp, "iOS", plan.identifier, false, plan.displayName, plan.title, plan.duration);
    const androidProd = await ensureProductForApp(client, project.id, existingProds.items ?? [], androidApp, "Android", plan.playStoreIdentifier, false, plan.displayName, plan.title, plan.duration);

    // Add test store prices
    const { error: priceError } = await client.post<TestStorePricesResponse>({
      url: "/projects/{project_id}/products/{product_id}/test_store_prices",
      path: { project_id: project.id, product_id: testProd.id },
      body: { prices: plan.prices },
    });
    if (priceError && (priceError as any)?.type !== "resource_already_exists") {
      console.warn("Price warning:", JSON.stringify(priceError));
    } else {
      console.log("Prices set for test store product");
    }

    // Attach to entitlement
    const { error: attEntErr } = await attachProductsToEntitlement({
      client,
      path: { project_id: project.id, entitlement_id: entitlement.id },
      body: { product_ids: [testProd.id, iosProd.id, androidProd.id] },
    });
    if (attEntErr && (attEntErr as any)?.type !== "unprocessable_entity_error") {
      throw new Error(`Failed to attach to entitlement: ${JSON.stringify(attEntErr)}`);
    }
    console.log("Products attached to entitlement");

    // Package
    let pkg: Package;
    const existingPkg = existingPkgs.items?.find(p => p.lookup_key === plan.packageLookupKey);
    if (existingPkg) {
      pkg = existingPkg;
      console.log("Package found:", pkg.id);
    } else {
      const { data, error } = await createPackages({ client, path: { project_id: project.id, offering_id: offering.id }, body: { lookup_key: plan.packageLookupKey, display_name: plan.packageDisplayName } });
      if (error) throw new Error(`Failed to create package: ${JSON.stringify(error)}`);
      pkg = data;
      console.log("Created package:", pkg.id);
    }

    const { error: attPkgErr } = await attachProductsToPackage({
      client,
      path: { project_id: project.id, package_id: pkg.id },
      body: { products: [
        { product_id: testProd.id, eligibility_criteria: "all" },
        { product_id: iosProd.id, eligibility_criteria: "all" },
        { product_id: androidProd.id, eligibility_criteria: "all" },
      ]},
    });
    if (attPkgErr && !(attPkgErr as any)?.message?.includes("Cannot attach product")) {
      console.warn("Package attach warning:", JSON.stringify(attPkgErr));
    } else {
      console.log("Products attached to package");
    }
  }

  // 7. Print API keys
  const { data: testKeys } = await listAppPublicApiKeys({ client, path: { project_id: project.id, app_id: testApp.id } });
  const { data: iosKeys } = await listAppPublicApiKeys({ client, path: { project_id: project.id, app_id: iosApp.id } });
  const { data: androidKeys } = await listAppPublicApiKeys({ client, path: { project_id: project.id, app_id: androidApp.id } });

  console.log("\n====================");
  console.log("Trade Daily RevenueCat setup complete!");
  console.log("Project ID:", project.id);
  console.log("Test Store App ID:", testApp.id);
  console.log("iOS App ID:", iosApp.id);
  console.log("Android App ID:", androidApp.id);
  console.log("Entitlement:", ENTITLEMENT_IDENTIFIER);
  console.log("EXPO_PUBLIC_REVENUECAT_TEST_API_KEY=", testKeys?.items?.[0]?.key ?? "N/A");
  console.log("EXPO_PUBLIC_REVENUECAT_IOS_API_KEY=", iosKeys?.items?.[0]?.key ?? "N/A");
  console.log("EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY=", androidKeys?.items?.[0]?.key ?? "N/A");
  console.log("REVENUECAT_PROJECT_ID=", project.id);
  console.log("REVENUECAT_TEST_STORE_APP_ID=", testApp.id);
  console.log("REVENUECAT_APPLE_APP_STORE_APP_ID=", iosApp.id);
  console.log("REVENUECAT_GOOGLE_PLAY_STORE_APP_ID=", androidApp.id);
  console.log("====================\n");
}

seed().catch(console.error);
