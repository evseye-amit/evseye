"use client";
import { useEffect, useState } from "react";
import { sessionFetch } from "../../lib/session-fetch";

type ReportKey = "all-fleet" | "allocation" | "submission";
const reports: Array<{ key: ReportKey; label: string; description: string }> = [
  { key: "all-fleet", label: "All Fleet Report", description: "All active fleet records and current hub details." },
  { key: "allocation", label: "Allocation Report", description: "Vehicle allocation and rider assignment history." },
  { key: "submission", label: "Submission Report", description: "Vehicle submission and inspection outcomes." },
];
const csvCell = (value: unknown) => { const text = value == null ? "" : String(value); return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
const flat = (value: unknown): string => value instanceof Date ? value.toISOString() : value && typeof value === "object" ? Object.values(value as Record<string, unknown>).join(" / ") : String(value ?? "");
export function FleetReports({ refreshKey }: { refreshKey: number }) {
  const [report, setReport] = useState<ReportKey>("all-fleet");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [message, setMessage] = useState("");
  const selected = reports.find(item => item.key === report)!;
  useEffect(() => {
    let active = true;
    setLoading(true);
    setMessage("");
    const query = new URLSearchParams(); if (from) query.set("from", from); if (to) query.set("to", to);
    const source = report === "all-fleet" ? "/api/v1/fleets?page=1&pageSize=100" : report === "allocation" ? "/api/v1/allocations?page=1&pageSize=100" : `/api/v1/client/fleet-reports/${report}?${query}`;
    void sessionFetch(source).then(async response => {
      const body = await response.json() as { data?: unknown; message?: string };
      if (!response.ok) throw new Error(body.message || "Unable to load report.");
      const payload = body.data;
      const nextRows = Array.isArray(payload) ? payload : payload && typeof payload === "object" && Array.isArray((payload as { items?: unknown }).items) ? (payload as { items: Record<string, unknown>[] }).items : [];
      if (!active) return;
      setRows(nextRows);
    }).catch(error => { if (active) setMessage(error instanceof Error ? error.message : "Unable to load report."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [report, from, to, refreshKey]);
  async function download() {
    setLoading(true); setMessage("");
    try {
      const query = new URLSearchParams(); if (from) query.set("from", from); if (to) query.set("to", to);
      const source = report === "all-fleet" ? "/api/v1/fleets?page=1&pageSize=100" : report === "allocation" ? "/api/v1/allocations?page=1&pageSize=100" : `/api/v1/client/fleet-reports/${report}?${query}`;
      const response = await sessionFetch(source);
      const body = await response.json() as { data?: Record<string, unknown>[]; message?: string };
      if (!response.ok) throw new Error(body.message || "Unable to generate report.");
      const payload = body.data;
      const nextRows = Array.isArray(payload) ? payload : payload && typeof payload === "object" && Array.isArray((payload as { items?: unknown }).items) ? (payload as { items: Record<string, unknown>[] }).items : [];
      if (!Array.isArray(nextRows)) throw new Error("The report response was not a list of rows.");
      setRows(nextRows);
      const headers = report === "all-fleet" ? ["Fleet code", "Vehicle number", "Chassis number", "Model", "Status", "Ownership", "Current hub", "Home hub", "Created at", "Updated at"] : report === "allocation" ? ["Allocation ID", "Fleet code", "Vehicle number", "Rider", "Mobile", "Status", "Allocated at", "Deallocated at", "Work partner", "Deployment status", "Created at"] : ["Submission ID", "Fleet code", "Vehicle number", "Rider", "Rider mobile", "Submission status", "Inspection status", "Checks complete", "Safe for reuse", "Mechanic", "Summary", "Confirmed at", "Created at"];
      const values = nextRows.map(row => report === "all-fleet" ? [row.fleetCode, row.vehicleNumber, row.chassisNumber, row.modelName, row.status, row.ownershipType, (row.currentHub as { name?: string } | null)?.name, (row.homeHub as { name?: string } | null)?.name, row.createdAt, row.updatedAt] : report === "allocation" ? [row.id, (row.fleet as { fleetCode?: string } | null)?.fleetCode, (row.fleet as { vehicleNumber?: string } | null)?.vehicleNumber, (row.rider as { name?: string } | null)?.name, (row.rider as { mobile?: string } | null)?.mobile, row.status, row.allocatedAt, row.deallocatedAt, (row.mobileDeployment as { workPartnerName?: string } | null)?.workPartnerName, (row.mobileDeployment as { status?: string } | null)?.status, row.createdAt] : [row.id, (row.allocation as { fleet?: { fleetCode?: string; vehicleNumber?: string }; rider?: { name?: string; mobile?: string } } | null)?.fleet?.fleetCode, (row.allocation as { fleet?: { fleetCode?: string; vehicleNumber?: string }; rider?: { name?: string; mobile?: string } } | null)?.fleet?.vehicleNumber, (row.allocation as { rider?: { name?: string; mobile?: string } } | null)?.rider?.name, (row.allocation as { rider?: { name?: string; mobile?: string } } | null)?.rider?.mobile, row.status, (row.inspection as { status?: string } | null)?.status, row.mechanicChecksComplete, (row.inspection as { safeForReuse?: boolean } | null)?.safeForReuse, ((row.reports as Array<{ mechanicName?: string }> | undefined)?.[0])?.mechanicName, ((row.reports as Array<{ summary?: string }> | undefined)?.[0])?.summary, row.confirmedAt, row.createdAt]);
      const csv = [headers, ...values].map(row => row.map(value => csvCell(flat(value))).join(",")).join("\n");
      const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${report}-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url); setMessage(`${nextRows.length} rows downloaded.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to generate report."); } finally { setLoading(false); }
  }
  void refreshKey;
  const display = (row: Record<string, unknown>) => report === "all-fleet" ? [row.fleetCode, row.vehicleNumber, row.status, (row.currentHub as { name?: string } | null)?.name, row.createdAt] : report === "allocation" ? [(row.fleet as { vehicleNumber?: string; fleetCode?: string } | null)?.vehicleNumber || (row.fleet as { fleetCode?: string } | null)?.fleetCode, (row.rider as { name?: string } | null)?.name, row.status, row.allocatedAt, row.deallocatedAt] : [(row.allocation as { fleet?: { vehicleNumber?: string; fleetCode?: string }; rider?: { name?: string } } | null)?.fleet?.vehicleNumber || (row.allocation as { fleet?: { fleetCode?: string } } | null)?.fleet?.fleetCode, (row.allocation as { rider?: { name?: string } } | null)?.rider?.name, row.status, (row.inspection as { status?: string } | null)?.status, row.confirmedAt];
  const previewHeaders = report === "all-fleet" ? ["Fleet", "Vehicle", "Status", "Current hub", "Created"] : report === "allocation" ? ["Fleet", "Rider", "Status", "Allocated", "Deallocated"] : ["Fleet", "Submission status", "Inspection status", "Confirmed", "Created"];
  return <section className="sa-form"><div className="client-page-head"><div><h2>Fleet reports</h2><p>Download client fleet operations data as CSV.</p></div><div className="sa-actions"><button onClick={() => void download()} disabled={loading}>{loading ? "Preparing…" : "Download CSV"}</button></div></div><div className="autopay-tabs" role="tablist" aria-label="Fleet reports">{reports.map(item => <button key={item.key} type="button" role="tab" aria-selected={report === item.key} onClick={() => { setReport(item.key); setRows([]); setMessage(""); }}>{item.label}</button>)}</div><p className="muted">{selected.description}</p><div className="form-grid"><label>From<input type="date" value={from} onChange={event => { setFrom(event.target.value); setRows([]); }} /></label><label>To<input type="date" value={to} onChange={event => { setTo(event.target.value); setRows([]); }} /></label></div>{message && <p className={message.includes("downloaded") ? "notice" : "error"} role="status">{message}</p>}{rows.length > 0 && <div className="client-data-table"><table><thead><tr>{previewHeaders.map(header => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={String(row.id ?? index)}>{display(row).map((value, column) => <td key={column}>{flat(value) || "—"}</td>)}</tr>)}</tbody></table></div>}{!loading && rows.length === 0 && <p className="muted">Click Download CSV to load the report preview and download the same rows.</p>}</section>;
}
