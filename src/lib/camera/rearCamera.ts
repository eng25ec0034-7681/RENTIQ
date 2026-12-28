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
    throw new Error(
      `${errName}: Camera is busy — close other apps using it and retry`
    );
  }
  if (errName === "NotAllowedError") {
    throw new Error("NotAllowedError: Camera permission was denied");
  }
  throw lastErr instanceof Error
    ? new Error(`${errName || "CameraError"}: ${lastErr.message}`)
    : new Error("Unable to access camera");
}
