export async function getRearCameraStream(): Promise<MediaStream> {
  const constraintsList: MediaStreamConstraints[] = [
    { video: { facingMode: { exact: "environment" } } },
    { video: { facingMode: { ideal: "environment" } } },
    { video: true },
  ];

  let lastErr: unknown = null;
  for (const constraints of constraintsList) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastErr = err;
    }
  }

  const errName =
    lastErr instanceof DOMException || lastErr instanceof Error
      ? lastErr.name
      : "";
  if (errName === "NotAllowedError") {
    throw new Error("Allow camera access in your browser settings");
  }
  if (errName === "NotFoundError") {
    throw new Error("No camera found on this device");
  }
  if (errName === "NotReadableError") {
    throw new Error("Camera is in use by another app");
  }
  throw new Error(errName || "CameraError");
}
