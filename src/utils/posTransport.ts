const CHUNK_SIZE = 256;

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator && !!navigator.serial;
}

export function isWebUsbSupported(): boolean {
  return typeof navigator !== 'undefined' && 'usb' in navigator && !!navigator.usb;
}

export async function printViaWebSerial(
  bytes: Uint8Array,
  baudRate = 9600
): Promise<string> {
  if (!navigator.serial) {
    throw new Error('Web Serial API is not supported in this browser. Use Chrome or Edge.');
  }

  let port: SerialPort | null = null;
  let writer: WritableStreamDefaultWriter<Uint8Array> | null = null;

  try {
    port = await navigator.serial.requestPort();
    await port.open({ baudRate });

    if (!port.writable) {
      throw new Error('Selected serial port is not writable.');
    }

    writer = port.writable.getWriter();
    for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
      const slice = bytes.slice(offset, offset + CHUNK_SIZE);
      await writer.write(slice);
    }

    return `Sent ${bytes.length.toLocaleString()} bytes via Web Serial (${baudRate} baud).`;
  } finally {
    try {
      if (writer) {
        writer.releaseLock();
      }
    } catch {
      // ignore
    }
    try {
      if (port) {
        await port.close();
      }
    } catch {
      // ignore
    }
  }
}

export async function printViaWebUsb(bytes: Uint8Array): Promise<string> {
  if (!navigator.usb) {
    throw new Error('WebUSB API is not supported in this browser. Use Chrome or Edge.');
  }

  let device: USBDevice | null = null;
  let claimedInterface: number | null = null;

  try {
    // Allow user to pick any USB device (since many POS printers use vendor-specific class 0xFF or printer class 0x07)
    device = await navigator.usb.requestDevice({
      filters: [{ classCode: 7 }, { classCode: 255 }],
    });

    await device.open();
    if (!device.configuration && device.configurations.length > 0) {
      await device.selectConfiguration(device.configurations[0].configurationValue);
    }

    const config = device.configuration;
    if (!config) {
      throw new Error('USB printer has no active configuration.');
    }

    // Find an interface with a bulk OUT endpoint
    let endpointNumber: number | null = null;
    for (const iface of config.interfaces) {
      const alt = iface.alternate;
      const outEp = alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
      if (outEp) {
        claimedInterface = iface.interfaceNumber;
        endpointNumber = outEp.endpointNumber;
        break;
      }
    }

    if (claimedInterface === null || endpointNumber === null) {
      throw new Error('Could not find a bulk OUT print endpoint on the selected USB device.');
    }

    await device.claimInterface(claimedInterface);

    for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
      const slice = bytes.slice(offset, offset + CHUNK_SIZE);
      await device.transferOut(endpointNumber, slice);
    }

    const name = device.productName || 'USB POS Printer';
    return `Sent ${bytes.length.toLocaleString()} bytes to ${name}.`;
  } finally {
    if (device && claimedInterface !== null) {
      try {
        await device.releaseInterface(claimedInterface);
      } catch {
        // ignore
      }
    }
    if (device && device.opened) {
      try {
        await device.close();
      } catch {
        // ignore
      }
    }
  }
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
