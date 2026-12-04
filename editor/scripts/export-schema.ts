import fs from "fs";
import path from "path";
import { exportClipTypesSchema } from "../src/registry/index.js";
import { elementPackSchemaDoc } from "../src/registry/elementPack.js";

const schemaDir = path.join(process.cwd(), "schema");

fs.mkdirSync(schemaDir, { recursive: true });

const clipTypes = exportClipTypesSchema();
fs.writeFileSync(
  path.join(schemaDir, "clip-types.json"),
  JSON.stringify(clipTypes, null, 2),
  "utf-8",
);

fs.writeFileSync(
  path.join(schemaDir, "element-pack.schema.json"),
  JSON.stringify(elementPackSchemaDoc(), null, 2),
  "utf-8",
);

console.log("Schema exportado en schema/clip-types.json y schema/element-pack.schema.json");
