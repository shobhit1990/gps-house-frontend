import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Status } from "@/enums/Status";
import { ticketTypes } from "@/interfaces/RaiseTicket";
import { apiErrorMessage } from "@/lib/apiErrorMessage";
import { useGetClientMasterQuery, useGetTransporterMasterQuery, useGetVehicleMasterQuery } from "@/store/services/api/Master";
import { useCreateRaiseTicketMutation } from "@/store/services/api/RaiseTicket";

type AddRaisedTicketProps = {
  isDark: boolean;
  onClose: () => void;
  onSaved: () => void;
};

export function AddRaisedTicket({ isDark, onClose, onSaved }: AddRaisedTicketProps) {
  const { data: clients = [], isLoading: clientsLoading, isError: clientsError } = useGetClientMasterQuery();
  const { data: allVehicles = [], isLoading: vehiclesLoading, isError: vehiclesError } = useGetVehicleMasterQuery();
  const [createTicket, { isLoading: isSaving }] = useCreateRaiseTicketMutation();
  const [client, setClient] = useState("");
  const [transporter, setTransporter] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [ticketType, setTicketType] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState("");

  const {
    data: transporters = [],
    isLoading: transportersLoading,
    isError: transportersError,
  } = useGetTransporterMasterQuery(client ? { client } : undefined, { skip: !client });

  const vehicles = useMemo(() => {
    return allVehicles.filter((item) => {
      const clientOk = !client || !item.clientId || item.clientId === client;
      const transporterOk = !transporter || item.transporterId === transporter;
      return clientOk && transporterOk;
    });
  }, [allVehicles, client, transporter]);

  useEffect(() => {
    if (!transporter) return;
    if (transporters.some((item) => item.id === transporter)) return;
    setTransporter("");
    setVehicle("");
  }, [transporter, transporters]);

  useEffect(() => {
    if (!vehicle) return;
    if (vehicles.some((item) => item.id === vehicle)) return;
    setVehicle("");
  }, [vehicle, vehicles]);

  const onClientChange = (next: string) => {
    setClient(next);
    setTransporter("");
    setVehicle("");
  };

  const onTransporterChange = (next: string) => {
    setTransporter(next);
    setVehicle("");
  };

  const inputClass = `h-11 w-full rounded-lg border px-3 text-sm outline-none transition focus:ring-2 ${
    isDark
      ? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/[0.08] [color-scheme:dark]"
      : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100 [color-scheme:light]"
  }`;

  const labelClass = `mb-1.5 block text-sm font-medium ${isDark ? "text-slate-200" : "text-slate-700"}`;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;
    if (!ticketType || !description.trim()) {
      setFormError("Select a ticket type and describe the issue.");
      return;
    }
    try {
      await createTicket({
        client: client || undefined,
        transporter: transporter || undefined,
        vehicle: vehicle || undefined,
        ticketType,
        description: description.trim(),
        status: Status.ACTIVE,
        reason: "New ticket raised",
      }).unwrap();
      toast.success("Ticket raised.");
      onSaved();
    } catch (error) {
      setFormError(apiErrorMessage(error, "Could not raise the ticket. Please try again."));
    }
  };

  const closeOnEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") onClose();
  };

  return (
    <div
      className={`fixed inset-0 z-[800] flex items-center justify-center overflow-y-auto p-3 backdrop-blur-sm sm:p-6 ${isDark ? "bg-[#020718]/80" : "bg-slate-900/50"}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={closeOnEscape}
    >
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="raised-ticket-title"
        className={`relative app-dialog-panel my-auto w-full max-w-[1100px] overflow-hidden rounded-2xl border shadow-[0_24px_80px_rgba(0,0,0,0.35)] ${
          isDark ? "border-white/[0.10] bg-gradient-to-br from-[#0b1835] via-[#08142e] to-[#10102d]" : "border-slate-200 bg-white"
        }`}
      >
        <header className={`flex items-center justify-between border-b px-5 py-4 sm:px-7 ${isDark ? "border-white/[0.08] bg-[#08142e]/80" : "border-slate-200 bg-white"}`}>
          <div>
            <p className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>Support</p>
            <h2 id="raised-ticket-title" className={`mt-1 text-lg font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>Raise a Ticket</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className={`rounded-lg p-2 transition ${isDark ? "text-slate-400 hover:bg-white/[0.06] hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="grid gap-x-6 gap-y-5 px-5 py-6 sm:grid-cols-2 sm:px-7 lg:grid-cols-4">
          <label>
            <span className={labelClass}>Client <span className="font-normal text-slate-500">(Optional)</span></span>
            <select className={inputClass} value={client} onChange={(event) => onClientChange(event.target.value)}>
              <option value="">Select Client</option>
              {clientsLoading ? <option disabled>Loading clients...</option> : null}
              {clientsError ? <option disabled>Could not load clients</option> : null}
              {clients.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className={labelClass}>Transporter <span className="font-normal text-slate-500">(Optional)</span></span>
            <select
              className={inputClass}
              value={transporter}
              disabled={false}
              onChange={(event) => onTransporterChange(event.target.value)}
            >
              <option value="">Select Transporter</option>
              {transportersLoading ? <option disabled>Loading transporters...</option> : null}
              {transportersError ? <option disabled>Could not load transporters</option> : null}
              {transporters.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className={labelClass}>Vehicle <span className="font-normal text-slate-500">(Optional)</span></span>
            <select
              className={inputClass}
              value={vehicle}
              disabled={false}
              onChange={(event) => setVehicle(event.target.value)}
            >
              <option value="">Select Vehicle</option>
              {vehiclesLoading ? <option disabled>Loading vehicles...</option> : null}
              {vehiclesError ? <option disabled>Could not load vehicles</option> : null}
              {vehicles.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className={labelClass}>Ticket Type <span className="text-rose-500">*</span></span>
            <select
              value={ticketType}
              onChange={(event) => {
                setTicketType(event.target.value);
                setFormError("");
              }}
              aria-invalid={Boolean(formError && !ticketType)}
              className={inputClass}
            >
              <option value="">Select</option>
              {ticketTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </label>

          <label className="sm:col-span-2 lg:col-span-2">
            <span className={labelClass}>Description <span className="text-rose-500">*</span></span>
            <textarea
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                setFormError("");
              }}
              aria-invalid={Boolean(formError && !description.trim())}
              rows={5}
              placeholder="Describe your issue..."
              className={`w-full resize-y rounded-lg border px-3 py-3 text-sm outline-none transition focus:ring-2 ${
                isDark
                  ? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/[0.08]"
                  : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"
              }`}
            />
            {formError ? <span role="alert" className={`mt-1 block text-xs ${isDark ? "text-rose-300" : "text-rose-600"}`}>{formError}</span> : null}
          </label>
        </div>

        <footer className={`flex justify-end border-t px-5 py-4 sm:px-7 ${isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-slate-50/70"}`}>
          <button
            type="submit"
            disabled={isSaving}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-5 text-sm font-semibold transition disabled:opacity-60 ${
              isDark ? "border-cyan-300/35 bg-cyan-300/[0.16] text-cyan-50 hover:bg-cyan-300/[0.24]" : "border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100"
            }`}
          >
            {isSaving ? "Raising..." : "Raise Ticket"}
          </button>
        </footer>
      </form>
    </div>
  );
}