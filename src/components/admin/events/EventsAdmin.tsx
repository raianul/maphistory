"use client";

import { AdminApp } from "../AdminApp";
import { EventEditor } from "./EventEditor";
import { EventList } from "./EventList";
import { EventPreview } from "./EventPreview";
import { DayPostAdmin } from "./DayPostAdmin";
import { OnThisDayAdmin } from "./OnThisDayAdmin";

type View = { kind: "list" } | { kind: "today" } | { kind: "post" } | { kind: "edit"; id: string } | { kind: "preview"; id: string };

/** The events admin behind the usual login: the list, "On this day", the day's Facebook post, one event's preview or editor. */
export function EventsAdmin({ id, view }: { id?: string; view?: "today" | "post" | "preview" }) {
  const v: View = view === "today" ? { kind: "today" } : view === "post" ? { kind: "post" } : id ? (view === "preview" ? { kind: "preview", id } : { kind: "edit", id }) : { kind: "list" };
  return (
    <AdminApp>
      {() =>
        v.kind === "today" ? <OnThisDayAdmin /> : v.kind === "post" ? <DayPostAdmin /> : v.kind === "preview" ? <EventPreview id={v.id} /> : v.kind === "edit" ? <EventEditor id={v.id} /> : <EventList />
      }
    </AdminApp>
  );
}
