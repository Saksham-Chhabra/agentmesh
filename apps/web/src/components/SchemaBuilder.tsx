import { useEffect, useRef, useState } from "react";
import { Code2, List, Plus, Trash2 } from "lucide-react";

type JsonFieldType = "string" | "number" | "integer" | "boolean" | "array" | "object";

interface FieldRow {
  id: string;
  name: string;
  type: JsonFieldType;
  description: string;
  required: boolean;
}

function schemaToRows(schema: Record<string, unknown> | null | undefined): FieldRow[] {
  if (!schema || typeof schema !== "object") return [];
  const props =
    schema.properties && typeof schema.properties === "object"
      ? (schema.properties as Record<string, Record<string, unknown>>)
      : {};
  const req = new Set(Array.isArray(schema.required) ? schema.required.map(String) : []);
  return Object.entries(props).map(([name, def], idx) => ({
    id: `${name}-${idx}`,
    name,
    type: isJsonFieldType(def?.type) ? def.type : "string",
    description: typeof def?.description === "string" ? def.description : "",
    required: req.has(name),
  }));
}

function isJsonFieldType(val: unknown): val is JsonFieldType {
  return (
    val === "string" ||
    val === "number" ||
    val === "integer" ||
    val === "boolean" ||
    val === "array" ||
    val === "object"
  );
}

function rowsToSchema(rows: FieldRow[]): Record<string, unknown> {
  const properties: Record<string, Record<string, unknown>> = {};
  const required: string[] = [];

  for (const row of rows) {
    const key = row.name.trim();
    if (!key) continue;
    const prop: Record<string, unknown> = { type: row.type };
    if (row.description.trim()) prop.description = row.description.trim();
    properties[key] = prop;
    if (row.required) required.push(key);
  }

  const out: Record<string, unknown> = {
    type: "object",
    properties,
  };
  if (required.length > 0) out.required = required;
  return out;
}

export function SchemaBuilder({
  label,
  value,
  nullable = false,
  onChange,
}: {
  label: string;
  value: Record<string, unknown> | null | undefined;
  nullable?: boolean;
  onChange: (next: Record<string, unknown> | null) => void;
}) {
  const [mode, setMode] = useState<"visual" | "raw">("visual");
  const [rows, setRows] = useState<FieldRow[]>(() => schemaToRows(value));
  const [rawText, setRawText] = useState(() => JSON.stringify(value ?? { type: "object", properties: {} }, null, 2));
  const [rawError, setRawError] = useState<string | null>(null);
  // Track the last schema we emitted locally so typing inside a row never rebuilds row IDs / steals focus.
  const lastCommittedRef = useRef<string | null>(null);

  useEffect(() => {
    const incomingJson = JSON.stringify(value ?? null);
    if (incomingJson === lastCommittedRef.current) {
      return;
    }
    lastCommittedRef.current = incomingJson;
    setRows(schemaToRows(value));
    setRawText(
      value ? JSON.stringify(value, null, 2) : nullable ? "null" : JSON.stringify({ type: "object", properties: {} }, null, 2),
    );
    setRawError(null);
  }, [value, nullable]);

  function commitRows(nextRows: FieldRow[]) {
    setRows(nextRows);
    const schema = rowsToSchema(nextRows);
    const emitted =
      nullable && Object.keys(schema.properties as Record<string, unknown>).length === 0 ? null : schema;
    lastCommittedRef.current = JSON.stringify(emitted);
    onChange(emitted);
  }

  function addField() {
    const nextIdx = rows.length + 1;
    commitRows([
      ...rows,
      {
        id: `field-${Date.now()}-${nextIdx}`,
        name: `field_${nextIdx}`,
        type: "string",
        description: "",
        required: false,
      },
    ]);
  }

  function updateRow(id: string, patch: Partial<FieldRow>) {
    commitRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function removeRow(id: string) {
    commitRows(rows.filter((r) => r.id !== id));
  }

  function applyRaw() {
    const trimmed = rawText.trim();
    if (nullable && (trimmed === "" || trimmed === "null")) {
      setRawError(null);
      onChange(null);
      return;
    }
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setRawError("Schema must be a JSON object.");
        return;
      }
      setRawError(null);
      onChange(parsed as Record<string, unknown>);
    } catch {
      setRawError("Invalid JSON syntax.");
    }
  }

  return (
    <div className="rounded-lg bg-[#0e1013] p-3.5" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <span className="text-[12px] font-medium text-[#b4bac4]">{label}</span>
        <div className="flex items-center gap-1 rounded-md bg-[#0b0c0e] p-0.5" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}>
          <button
            type="button"
            onClick={() => setMode("visual")}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[12px] font-medium ${
              mode === "visual" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
            }`}
          >
            <List className="h-3 w-3" /> Fields
          </button>
          <button
            type="button"
            onClick={() => {
              setRawText(
                value
                  ? JSON.stringify(value, null, 2)
                  : nullable
                    ? "null"
                    : JSON.stringify({ type: "object", properties: {} }, null, 2),
              );
              setMode("raw");
            }}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[12px] font-medium ${
              mode === "raw" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
            }`}
          >
            <Code2 className="h-3 w-3" /> JSON
          </button>
        </div>
      </div>

      {mode === "visual" ? (
        <div className="space-y-2">
          {rows.length === 0 ? (
            <p className="text-[12px] text-[#8b93a1]">
              {nullable ? "No schema enforced (optional)." : "No properties defined yet."}
            </p>
          ) : (
            <div className="space-y-1.5">
              {rows.map((row) => (
                <div key={row.id} className="grid gap-2 sm:grid-cols-12 sm:items-center">
                  <input
                    value={row.name}
                    onChange={(e) => updateRow(row.id, { name: e.target.value.replace(/[^a-zA-Z0-9_]/g, "") })}
                    placeholder="field_name"
                    className="field-input min-h-[34px] font-mono text-[12px] sm:col-span-3"
                  />
                  <select
                    value={row.type}
                    onChange={(e) => updateRow(row.id, { type: e.target.value as JsonFieldType })}
                    className="field-input min-h-[34px] font-mono text-[12px] sm:col-span-2"
                  >
                    <option value="string">string</option>
                    <option value="number">number</option>
                    <option value="integer">integer</option>
                    <option value="boolean">boolean</option>
                    <option value="array">array</option>
                    <option value="object">object</option>
                  </select>
                  <input
                    value={row.description}
                    onChange={(e) => updateRow(row.id, { description: e.target.value })}
                    placeholder="Description"
                    className="field-input min-h-[34px] text-[12px] sm:col-span-4"
                  />
                  <label className="inline-flex items-center gap-1.5 text-[12px] text-[#b4bac4] sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={row.required}
                      onChange={(e) => updateRow(row.id, { required: e.target.checked })}
                      className="accent-[#f1f3f5]"
                    />
                    Required
                  </label>
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#8b93a1] hover:bg-white/[0.06] hover:text-[#e27d7d] sm:col-span-1"
                    aria-label="Remove field"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2 pt-1">
            <button type="button" onClick={addField} className="btn-secondary min-h-[30px] px-2.5 text-[12px]">
              <Plus className="h-3 w-3" /> Add property
            </button>
            {nullable && rows.length > 0 && (
              <button
                type="button"
                onClick={() => commitRows([])}
                className="text-[12px] text-[#8b93a1] hover:text-[#f1f3f5]"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <textarea
            rows={6}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            onBlur={applyRaw}
            className="field-input font-mono text-[12px]"
          />
          <div className="flex items-center justify-between gap-2">
            {rawError ? (
              <span className="text-[12px] text-[#e8a3a3]">{rawError}</span>
            ) : (
              <span className="text-[12px] text-[#8b93a1]">Synced with Visual Fields editor.</span>
            )}
            <button type="button" onClick={applyRaw} className="btn-secondary min-h-[30px] px-2.5 text-[12px]">
              Apply JSON
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
