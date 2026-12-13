import type { SupabaseClient } from "@supabase/supabase-js";

export interface SavedAddress {
  id: string;
  user_id: string;
  label: string;
  address: string;
  is_default: boolean;
}

export interface CreateSavedAddressInput {
  user_id: string;
  label: string;
  address: string;
  is_default?: boolean;
}

export async function fetchSavedAddresses(
  supabase: SupabaseClient,
  userId: string
): Promise<SavedAddress[]> {
  const { data, error } = await supabase
    .from("saved_addresses")
    .select("id, user_id, label, address, is_default")
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("label", { ascending: true });

  if (error || !Array.isArray(data)) {
    return [];
  }

  return data as SavedAddress[];
}

export async function createSavedAddress(
  supabase: SupabaseClient,
  input: CreateSavedAddressInput
): Promise<{ data: SavedAddress | null; error: string | null }> {
  const payload: CreateSavedAddressInput = {
    user_id: input.user_id,
    label: input.label.trim() || "Saved",
    address: input.address.trim(),
    is_default: Boolean(input.is_default),
  };

  const { data, error } = await supabase
    .from("saved_addresses")
    .insert(payload)
    .select("id, user_id, label, address, is_default")
    .single();

  if (error) {
    return { data: null, error: error.message };
  }

  return { data: data as SavedAddress, error: null };
}
