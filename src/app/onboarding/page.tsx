"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, Loader2, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const PHONE_REGEX = /^[6-9]\d{9}$/;

export default function OnboardingPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [userId, setUserId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [college, setCollege] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    async function loadUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!mounted) return;

      if (!user) {
        router.replace("/signup");
        return;
      }

      setUserId(user.id);

      const { data: profile } = await supabase
        .from("profiles")
        .select(
          "name, display_name, phone, college, profile_photo_url, onboarding_completed"
        )
        .eq("id", user.id)
        .maybeSingle();

      if (!mounted) return;

      if (profile?.onboarding_completed) {
        router.replace("/");
        return;
      }

      if (profile) {
        if (profile.name || profile.display_name) {
          setDisplayName(profile.name || profile.display_name || "");
        }
        if (profile.phone) setPhone(profile.phone);
        if (profile.college) setCollege(profile.college);
        if (profile.profile_photo_url) {
          setExistingPhotoUrl(profile.profile_photo_url);
          setPhotoPreview(profile.profile_photo_url);
        }
      }

      setLoading(false);
    }

    loadUser();

    return () => {
      mounted = false;
    };
  }, [router]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be smaller than 5 MB.");
      return;
    }

    setError(null);
    setPhotoFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPhotoPreview(objectUrl);
  };

  const isPhoneValid = PHONE_REGEX.test(phone.trim());
  const hasPhoto = Boolean(photoFile || existingPhotoUrl);
  const isFormValid =
    displayName.trim().length > 0 && isPhoneValid && hasPhoto && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || !userId) return;

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError("Please enter your name.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const supabase = createClient();
      let finalPhotoUrl = existingPhotoUrl;

      if (photoFile) {
        const filePath = `${userId}/avatar.jpg`;
        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(filePath, photoFile, {
            upsert: true,
            contentType: photoFile.type || "image/jpeg",
          });

        if (uploadError) {
          throw new Error(uploadError.message || "Failed to upload photo.");
        }

        const { data: publicUrlData } = supabase.storage
          .from("avatars")
          .getPublicUrl(filePath);

        finalPhotoUrl = publicUrlData.publicUrl;
      }

      const { error: updateError } = await supabase
        .from("profiles")
        .upsert(
          {
            id: userId,
            name: trimmedName,
            display_name: trimmedName,
            phone: phone.trim(),
            college: college.trim() || null,
            profile_photo_url: finalPhotoUrl,
            onboarding_completed: true,
          },
          { onConflict: "id" }
        );

      if (updateError) {
        throw new Error(updateError.message || "Failed to save profile.");
      }

      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong. Try again."
      );
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-6 h-6 animate-spin text-brand-teal" />
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-slate-900">
            Complete your profile
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Add your details to start renting, printing, and sending parcels on
            campus.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Profile Photo */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="relative w-24 h-24 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 hover:border-brand-teal flex items-center justify-center overflow-hidden transition-colors group"
              aria-label="Upload profile photo"
            >
              {photoPreview ? (
                <img
                  src={photoPreview}
                  alt="Profile preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-10 h-10 text-slate-400 group-hover:text-brand-teal transition-colors" />
              )}
              <span className="absolute bottom-0 inset-x-0 bg-slate-900/60 text-white py-1 flex items-center justify-center">
                <Camera className="w-3.5 h-3.5" />
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />
            <span className="text-xs text-slate-500 mt-2">
              Profile photo <span className="text-red-500">*</span>
            </span>
          </div>

          {/* Display Name */}
          <div>
            <label
              htmlFor="display-name"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Display Name <span className="text-red-500">*</span>
            </label>
            <input
              id="display-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-teal/40 focus:border-brand-teal text-sm"
            />
          </div>

          {/* Phone */}
          <div>
            <label
              htmlFor="phone"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Phone Number <span className="text-red-500">*</span>
            </label>
            <input
              id="phone"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              required
              value={phone}
              onChange={(e) =>
                setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
              }
              placeholder="10-digit mobile number"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-teal/40 focus:border-brand-teal text-sm"
            />
            {phone.length > 0 && !isPhoneValid && (
              <p className="text-xs text-red-500 mt-1">
                Enter a valid 10-digit Indian mobile number starting with 6–9.
              </p>
            )}
          </div>

          {/* College */}
          <div>
            <label
              htmlFor="college"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              College / Department
            </label>
            <input
              id="college"
              type="text"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              placeholder="e.g. School of Engineering, DSU"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-teal/40 focus:border-brand-teal text-sm"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-600">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={!isFormValid}
            className="w-full py-3 px-4 rounded-xl bg-brand-teal text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Complete Profile
              </>
            )}
          </button>
        </form>
      </div>
    </main>
  );
}
