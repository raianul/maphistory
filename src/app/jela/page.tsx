import { permanentRedirect } from "next/navigation";
import { BULI_PATH } from "@/lib/jela/shared";

/** The district picker moved to /buli (the map); the district pages stay at /jela/<district>. */
export default function JelaPage() {
  permanentRedirect(BULI_PATH);
}
