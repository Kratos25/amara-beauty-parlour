"use client";

import { useEffect, useRef, useState } from "react";
import {
  addCustomer,
  billingErrorMessage,
  formatDateIST,
  looksLikePhone,
  normalizeIndianMobile,
  searchCustomers,
  type CounterCustomer,
} from "@/lib/billing";
import { C, ErrorText, ghostButton, inputClass, labelStyle, primaryButton, sans, serif } from "./ui";

export type CustomerChoice = CounterCustomer | "walk-in" | null;

interface Props {
  value: CustomerChoice;
  onChange: (value: CustomerChoice) => void;
}

const visitText = (c: CounterCustomer) =>
  c.visit_count === 0
    ? "No visits yet"
    : `${c.visit_count} visit${c.visit_count === 1 ? "" : "s"}${c.last_visit ? ` · last ${formatDateIST(c.last_visit)}` : ""}`;

export default function CustomerPicker({ value, onChange }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CounterCustomer[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [addError, setAddError] = useState("");
  const [saving, setSaving] = useState(false);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestId = useRef(0);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const runSearch = (text: string) => {
    if (timer.current) clearTimeout(timer.current);
    const q = text.trim();
    const tooShort = q.length < 2 || (/^[\d+()\s-]+$/.test(q) && q.replace(/\D/g, "").length < 4);
    if (tooShort) {
      requestId.current++;
      setResults([]); setSearched(false); setSearching(false); setSearchError("");
      return;
    }
    setSearching(true);
    timer.current = setTimeout(async () => {
      const id = ++requestId.current;
      try {
        const list = await searchCustomers(q);
        if (id !== requestId.current) return;
        setResults(list); setSearched(true); setSearchError("");
      } catch (err) {
        if (id === requestId.current) setSearchError(billingErrorMessage(err));
      } finally {
        if (id === requestId.current) setSearching(false);
      }
    }, 300);
  };

  const reset = () => {
    setQuery(""); setResults([]); setSearched(false); setSearchError("");
    setAdding(false); setNewName(""); setNewPhone(""); setAddError("");
  };

  const choose = (choice: CustomerChoice) => { reset(); onChange(choice); };

  const startAdding = () => {
    const q = query.trim();
    if (looksLikePhone(q)) { setNewPhone(q); setNewName(""); }
    else { setNewName(q); setNewPhone(""); }
    setAddError(""); setAdding(true);
  };

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name) { setAddError("Please enter the customer's name."); return; }
    if (!normalizeIndianMobile(newPhone)) { setAddError("Please enter a valid 10-digit mobile number."); return; }
    setSaving(true); setAddError("");
    try {
      const customer = await addCustomer(name, newPhone);
      choose(customer);
    } catch (err) {
      setAddError(billingErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ---- Selected ----
  if (value) {
    const walkIn = value === "walk-in";
    return (
      <div className="border p-4 flex items-center gap-4" style={{ backgroundColor: C.card, borderColor: "rgba(16,185,129,0.3)" }}>
        <div className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
          style={{ ...serif, fontSize: "1.3rem", backgroundColor: "rgba(181,72,90,0.15)", color: C.roseLight }}>
          {walkIn ? "W" : value.name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <p className="truncate" style={{ ...sans, color: C.ivory, fontSize: "1rem" }}>
            {walkIn ? "Walk-in customer" : value.name}
          </p>
          <p className="truncate" style={{ ...sans, color: C.muted, fontSize: "0.8rem", marginTop: "2px" }}>
            {walkIn ? "No number — won't appear in customer history" : `${value.phone_masked} · ${visitText(value)}`}
          </p>
          {!walkIn && value.existed && (
            <p style={{ ...sans, color: C.gold, fontSize: "0.75rem", marginTop: "4px" }}>
              This number was already saved, so her existing record is selected.
            </p>
          )}
        </div>
        <button onClick={() => choose(null)} className={`${ghostButton} shrink-0`}
          style={{ ...sans, color: C.text, background: "none", cursor: "pointer" }}>
          Change
        </button>
      </div>
    );
  }

  // ---- Add new customer ----
  if (adding) {
    return (
      <div className="border border-white/8 p-4" style={{ backgroundColor: C.card }}>
        <p style={{ ...labelStyle, marginBottom: "1rem" }}>New customer</p>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-customer-name" style={labelStyle}>Name *</label>
            <input id="new-customer-name" className={inputClass} style={sans} value={newName} maxLength={100}
              autoComplete="off" placeholder="Customer's name"
              onChange={e => { setNewName(e.target.value); setAddError(""); }} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-customer-phone" style={labelStyle}>Mobile number *</label>
            <input id="new-customer-phone" className={inputClass} style={sans} value={newPhone}
              type="tel" inputMode="tel" autoComplete="off" placeholder="10-digit mobile"
              onChange={e => { setNewPhone(e.target.value); setAddError(""); }} />
          </div>
        </div>
        {addError && <ErrorText>{addError}</ErrorText>}
        <div className="flex gap-2 mt-4">
          <button onClick={handleAdd} disabled={saving} className={`${primaryButton} flex-1`}
            style={{ ...sans, backgroundColor: C.rose, color: C.ivory, border: "none", cursor: "pointer" }}>
            {saving ? "Saving..." : "Add Customer"}
          </button>
          <button onClick={() => { setAdding(false); setAddError(""); }} className={ghostButton}
            style={{ ...sans, color: C.muted, background: "none", cursor: "pointer" }}>
            Back
          </button>
        </div>
      </div>
    );
  }

  // ---- Search ----
  const q = query.trim();
  return (
    <div>
      <div className="relative">
        <input className={inputClass} style={sans} value={query} type="search" autoComplete="off"
          aria-label="Search customer by name or mobile number"
          placeholder="Search name or mobile number"
          onChange={e => { setQuery(e.target.value); runSearch(e.target.value); }} />
        {searching && (
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[11px]" style={{ ...sans, color: C.faint }}>
            Searching…
          </span>
        )}
      </div>

      {searchError && <ErrorText>{searchError}</ErrorText>}

      {results.length > 0 && (
        <ul className="mt-2 border border-white/8 divide-y divide-white/5" style={{ backgroundColor: C.card }}>
          {results.map(c => (
            <li key={c.ref}>
              <button onClick={() => choose(c)} className="w-full text-left px-4 py-3 flex items-center gap-3 min-h-[56px]"
                style={{ background: "none", border: "none", cursor: "pointer" }}>
                <span className="flex-1 min-w-0">
                  <span className="block truncate" style={{ ...sans, color: C.ivory, fontSize: "0.95rem" }}>{c.name}</span>
                  <span className="block truncate" style={{ ...sans, color: C.muted, fontSize: "0.78rem", marginTop: "2px" }}>
                    {c.phone_masked} · {visitText(c)}
                  </span>
                </span>
                <span aria-hidden="true" style={{ color: C.faint }}>›</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {searched && !searching && results.length === 0 && q.length >= 2 && (
        <p className="mt-2 text-[13px]" style={{ ...sans, color: C.muted }}>
          No customer found for “{q}”.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 mt-3">
        <button onClick={startAdding} className={ghostButton}
          style={{ ...sans, color: C.roseLight, borderColor: "rgba(181,72,90,0.4)", background: "none", cursor: "pointer" }}>
          + New customer
        </button>
        <button onClick={() => choose("walk-in")} className={ghostButton}
          style={{ ...sans, color: C.muted, background: "none", cursor: "pointer" }}>
          Walk-in, no number
        </button>
      </div>
    </div>
  );
}
