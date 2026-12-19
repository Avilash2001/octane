import { useLocalSearchParams } from "expo-router";
import React from "react";
import { LogFillUpSheet } from "@/components/log-fill-up/log-fill-up-sheet";

/** Edit Fill-Up: the Log Fill-Up form, filled with a past Fill-Up's values. */
export default function EditFillUpScreen() {
  const { fillUpId } = useLocalSearchParams<{ fillUpId?: string }>();
  // A missing id shows the sheet's "no longer in your ledger" state.
  return <LogFillUpSheet fillUpId={typeof fillUpId === "string" ? fillUpId : ""} />;
}
