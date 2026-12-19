import { unavailableScanPort, type ScanPort } from "@/services/scan-port";

/** Web has no camera Scan: the photo slots are hidden. */
export const deviceScanPort: ScanPort = unavailableScanPort;
