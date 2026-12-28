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
  if (errName === "NotFoundError" || errName === "NotReadableError") {
    throw new Error("Camera is busy — close other apps using it and retry");
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error("Unable to access camera");
}
