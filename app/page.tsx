"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Camera, Upload, X, ChevronDown, ChevronRight } from "lucide-react"
import jsPDF from "jspdf"

// PDF.js setup with forced version compatibility
let pdfjsLib: any = null
let pdfWorkerReady = false

// Initialize PDF.js only on client side with forced version matching
if (typeof window !== "undefined") {
  // Force load a specific, known-working version of PDF.js
  const loadPDFJS = async () => {
    try {
      // Clear any existing PDF.js instances
      if ((window as any).pdfjsLib) {
        delete (window as any).pdfjsLib
      }

      // Load a specific version of PDF.js that we know works
      const script = document.createElement("script")
      script.src = "https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js"
      script.onload = async () => {
        try {
          pdfjsLib = (window as any).pdfjsLib

          if (!pdfjsLib) {
            console.error("PDF.js failed to load")
            return
          }

          console.log(`PDF.js loaded, version: ${pdfjsLib.version || "3.11.174"}`)

          // Set the worker to the exact same version
          pdfjsLib.GlobalWorkerOptions.workerSrc = "https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js"

          // Test if everything works
          try {
            // Create a minimal test PDF to verify worker compatibility
            const testPdf = new Uint8Array([
              0x25,
              0x50,
              0x44,
              0x46,
              0x46,
              0x2d,
              0x31,
              0x2e,
              0x34, // %PDF-1.4
              0x0a,
              0x25,
              0xe2,
              0xe3,
              0xcf,
              0xd3,
              0x0a,
            ])

            await pdfjsLib.getDocument({ data: testPdf }).promise.catch(() => {
              // Expected to fail, we just want to test worker loading
            })

            pdfWorkerReady = true
            console.log("PDF.js worker ready")
          } catch (workerError) {
            console.warn("PDF worker test failed, trying without worker:", workerError)

            // Fallback: disable worker entirely
            pdfjsLib.GlobalWorkerOptions.workerSrc = null
            pdfWorkerReady = true
            console.log("PDF.js running without worker (main thread)")
          }
        } catch (error) {
          console.error("PDF.js initialization error:", error)
          pdfWorkerReady = false
        }
      }

      script.onerror = () => {
        console.error("Failed to load PDF.js script")
        pdfWorkerReady = false
      }

      document.head.appendChild(script)
    } catch (error) {
      console.error("PDF.js setup failed:", error)
      pdfWorkerReady = false
    }
  }

  loadPDFJS()
}

interface UploadedFile {
  id: string
  file: File
  type: "upload" | "camera"
  preview?: string
}

interface BelegData {
  id: number
  fahrtkosten: string
  betrag: number
  gefahreneKilometer: number
  files: UploadedFile[]
}

interface UnterkunftsBelegData {
  id: number
  unterkunftsart: string
  betrag: number
  sonstigeBezeichnung: string
  files: UploadedFile[]
}

interface AuslagenBelegData {
  id: number
  auslagenart: string
  betrag: number
  sonstigeBezeichnung: string
  files: UploadedFile[]
}

// Define options arrays outside the component
const fahrtkostenOptions = [
  { value: "FKE", label: "Eigener PKW" },
  { value: "FKM", label: "Mietwagen" },
  { value: "FKO", label: "Öffentliche Verkehrsmittel" },
  { value: "FKP", label: "Parkgebühren" },
  { value: "FKF", label: "Flugzeug" },
  { value: "FKT", label: "Taxi" },
]

const unterkunftsOptions = [
  { value: "UVH", label: "Hotel" },
  { value: "UVP", label: "Pension/Gästehaus" },
  { value: "UVF", label: "Ferienwohnung/Apartment" },
  { value: "UVA", label: "Airbnb/Private Unterkunft" },
  { value: "UVJ", label: "Jugendherberge/Hostel" },
  { value: "UVS", label: "Sonstige Unterkunft" },
]

const auslagenOptions = [
  { value: "AVT", label: "Telefon/Internet" },
  { value: "AVB", label: "Materialien" },
  { value: "AVV", label: "Gebühren" },
  { value: "AVG", label: "Speisen & Getränke" },
  { value: "AVS", label: "Sonstige Auslagen" },
]

export default function ReisekostenabrechnungForm() {
  const [projekt, setProjekt] = useState("")
  const [name, setName] = useState("")
  const [erstellt] = useState(new Date().toLocaleDateString("de-DE"))
  const [belege, setBelege] = useState<BelegData[]>([
    { id: 101, fahrtkosten: "", betrag: 0, gefahreneKilometer: 0, files: [] },
    { id: 102, fahrtkosten: "", betrag: 0, gefahreneKilometer: 0, files: [] },
    { id: 103, fahrtkosten: "", betrag: 0, gefahreneKilometer: 0, files: [] },
    { id: 104, fahrtkosten: "", betrag: 0, gefahreneKilometer: 0, files: [] },
    { id: 105, fahrtkosten: "", betrag: 0, gefahreneKilometer: 0, files: [] },
  ])
  const [unterkunftsBelege, setUnterkunftsBelege] = useState<UnterkunftsBelegData[]>([
    { id: 201, unterkunftsart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 202, unterkunftsart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 203, unterkunftsart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 204, unterkunftsart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 205, unterkunftsart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
  ])
  const [auslagenBelege, setAuslagenBelege] = useState<AuslagenBelegData[]>([
    { id: 301, auslagenart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 302, auslagenart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 303, auslagenart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 304, auslagenart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 305, auslagenart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 306, auslagenart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 307, auslagenart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 308, auslagenart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 309, auslagenart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
    { id: 310, auslagenart: "", betrag: 0, sonstigeBezeichnung: "", files: [] },
  ])
  const [gesamtkosten, setGesamtkosten] = useState(0)
  const [gesamtUnterkunftskosten, setGesamtUnterkunftskosten] = useState(0)
  const [gesamtAuslagenkosten, setGesamtAuslagenkosten] = useState(0)

  // Section visibility states
  const [showFahrtkosten, setShowFahrtkosten] = useState(false)
  const [showVerpflegung, setShowVerpflegung] = useState(false)
  const [showUnterkunft, setShowUnterkunft] = useState(false)
  const [showAuslagen, setShowAuslagen] = useState(false)
  const [reisebeginn, setReisebeginn] = useState("")
  const [reiseende, setReiseende] = useState("")
  const [anzahlStunden, setAnzahlStunden] = useState(0)
  const [pdfStatus, setPdfStatus] = useState<"idle" | "creating" | "ready" | "error">("idle")
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null)
  const [pdfError, setPdfError] = useState<string>("")
  const [signature, setSignature] = useState<string>("")
  const [isSignaturePadOpen, setIsSignaturePadOpen] = useState(false)
  const [dateValidationError, setDateValidationError] = useState<string>("")

  // Nach den bestehenden State-Variablen für Validierung, füge hinzu:
  const [kvxValidationError, setKvxValidationError] = useState<string>("")

  // Verpflegungsmehraufwand State
  const [kvxD, setKvxD] = useState(0) // Deutschland
  const [kvxN, setKvxN] = useState(0) // Namibia
  const [kvxS, setKvxS] = useState(0) // Simbabwe
  const [gvm, setGvm] = useState(0) // Gesamtkosten Verpflegungsmehraufwand

  // Deutschland Eingabeliste 1
  const [kvxD1, setKvxD1] = useState(0) // nur Frühstück
  const [kvxD2, setKvxD2] = useState(0) // nur Mittagessen
  const [kvxD3, setKvxD3] = useState(0) // nur Abendessen
  const [kvxD4, setKvxD4] = useState(0) // Frühstück + Mittagessen
  const [kvxD5, setKvxD5] = useState(0) // Frühstück + Abendessen
  const [kvxD6, setKvxD6] = useState(0) // Mittagessen + Abendessen
  const [kvxD7, setKvxD7] = useState(0) // alle drei Mahlzeiten

  // Namibia Eingabeliste 2
  const [kvxN1, setKvxN1] = useState(0) // nur Frühstück
  const [kvxN2, setKvxN2] = useState(0) // nur Mittagessen
  const [kvxN3, setKvxN3] = useState(0) // nur Abendessen
  const [kvxN4, setKvxN4] = useState(0) // Frühstück + Mittagessen
  const [kvxN5, setKvxN5] = useState(0) // Frühstück + Abendessen
  const [kvxN6, setKvxN6] = useState(0) // Mittagessen + Abendessen
  const [kvxN7, setKvxN7] = useState(0) // alle drei Mahlzeiten

  // Simbabwe Eingabeliste 3
  const [kvxS1, setKvxS1] = useState(0) // nur Frühstück
  const [kvxS2, setKvxS2] = useState(0) // nur Mittagessen
  const [kvxS3, setKvxS3] = useState(0) // nur Abendessen
  const [kvxS4, setKvxS4] = useState(0) // Frühstück + Mittagessen
  const [kvxS5, setKvxS5] = useState(0) // Frühstück + Abendessen
  const [kvxS6, setKvxS6] = useState(0) // Mittagessen + Abendessen
  const [kvxS7, setKvxS7] = useState(0) // alle drei Mahlzeiten

  const getFahrkostenLabel = (value: string) => {
    const option = fahrtkostenOptions.find((opt) => opt.value === value)
    return option ? option.label : ""
  }

  const getUnterkunftsLabel = (value: string) => {
    const option = unterkunftsOptions.find((opt) => opt.value === value)
    return option ? option.label : ""
  }

  const getAuslagenLabel = (value: string) => {
    const option = auslagenOptions.find((opt) => opt.value === value)
    return option ? option.label : ""
  }

  const updateBeleg = (id: number, field: keyof BelegData, value: any) => {
    setBelege((prev) => prev.map((beleg) => (beleg.id === id ? { ...beleg, [field]: value } : beleg)))
  }

  const updateUnterkunftsBeleg = (id: number, field: keyof UnterkunftsBelegData, value: any) => {
    setUnterkunftsBelege((prev) => prev.map((beleg) => (beleg.id === id ? { ...beleg, [field]: value } : beleg)))
  }

  const updateAuslagenBeleg = (id: number, field: keyof AuslagenBelegData, value: any) => {
    setAuslagenBelege((prev) => prev.map((beleg) => (beleg.id === id ? { ...beleg, [field]: value } : beleg)))
  }

  const generateFileId = () => {
    return Date.now().toString() + Math.random().toString(36).substr(2, 9)
  }

  // Add EXIF orientation reading function
  const getExifOrientation = (file: File): Promise<number> => {
    return new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        const view = new DataView(e.target?.result as ArrayBuffer)
        if (view.getUint16(0, false) !== 0xffd8) {
          resolve(1) // Not a JPEG
          return
        }
        const length = view.byteLength
        let offset = 2
        while (offset < length) {
          if (view.getUint16(offset + 2, false) <= 8) {
            resolve(1)
            return
          }
          const marker = view.getUint16(offset, false)
          offset += 2
          if (marker === 0xffe1) {
            if (view.getUint32((offset += 2), false) !== 0x45786966) {
              resolve(1)
              return
            }
            const little = view.getUint16((offset += 6), false) === 0x4949
            offset += view.getUint32(offset + 4, little)
            const tags = view.getUint16(offset, little)
            offset += 2
            for (let i = 0; i < tags; i++) {
              if (view.getUint16(offset + i * 12, little) === 0x0112) {
                resolve(view.getUint16(offset + i * 12 + 8, little))
                return
              }
            }
          } else if ((marker & 0xff00) !== 0xff00) {
            break
          } else {
            offset += view.getUint16(offset, false)
          }
        }
        resolve(1)
      }
      reader.readAsArrayBuffer(file)
    })
  }

  // Add function to rotate image based on EXIF orientation + additional 90° left rotation for portrait view
  const rotateImage = (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, orientation: number) => {
    const width = canvas.width
    const height = canvas.height

    // Apply EXIF orientation + 90° left + 180° for correct portrait orientation
    switch (orientation) {
      case 2:
        // Horizontal flip + 90° left + 180° = Horizontal flip + 270°
        canvas.width = height
        canvas.height = width
        ctx.transform(0, -1, -1, 0, height, width)
        break
      case 3:
        // 180° rotation + 90° left + 180° = 90° left
        canvas.width = height
        canvas.height = width
        ctx.transform(0, -1, 1, 0, 0, width)
        break
      case 4:
        // Vertical flip + 90° left + 180° = Vertical flip + 270°
        canvas.width = height
        canvas.height = width
        ctx.transform(0, 1, 1, 0, 0, 0)
        break
      case 5:
        // Vertical flip + 90° rotation + 90° left + 180° = Vertical flip + 360° = Vertical flip
        ctx.transform(1, 0, 0, -1, 0, height)
        break
      case 6:
        // 90° rotation + 90° left + 180° = 360° = 0° (no rotation)
        // No transformation needed
        break
      case 7:
        // Horizontal flip + 90° rotation + 90° left + 180° = Horizontal flip + 360° = Horizontal flip
        ctx.transform(-1, 0, 0, 1, width, 0)
        break
      case 8:
        // 270° rotation + 90° left + 180° = 540° = 180°
        ctx.transform(-1, 0, 0, -1, width, height)
        break
      default:
        // Normal orientation + 90° left + 180° = 270°
        canvas.width = height
        canvas.height = width
        ctx.transform(0, 1, -1, 0, height, 0)
        break
    }
  }

  // Improved function to handle file uploads with proper orientation detection
  const rotateImageForFileUpload = (
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    orientation: number,
  ) => {
    const width = canvas.width
    const height = canvas.height

    // Check if image is already in portrait format (height > width)
    const isAlreadyPortrait = height > width

    // Only apply EXIF corrections, don't force landscape to portrait conversion
    switch (orientation) {
      case 2:
        // Horizontal flip
        ctx.transform(-1, 0, 0, 1, width, 0)
        break
      case 3:
        // 180° rotation
        ctx.transform(-1, 0, 0, -1, width, height)
        break
      case 4:
        // Vertical flip
        ctx.transform(1, 0, 0, -1, 0, height)
        break
      case 5:
        // Vertical flip + 90° rotation
        canvas.width = height
        canvas.height = width
        ctx.transform(0, 1, 1, 0, 0, 0)
        break
      case 6:
        // 90° clockwise rotation
        canvas.width = height
        canvas.height = width
        ctx.transform(0, 1, -1, 0, height, 0)
        break
      case 7:
        // Horizontal flip + 90° rotation
        canvas.width = height
        canvas.height = width
        ctx.transform(0, -1, -1, 0, height, width)
        break
      case 8:
        // 270° clockwise rotation (90° counter-clockwise)
        canvas.width = height
        canvas.height = width
        ctx.transform(0, -1, 1, 0, 0, width)
        break
      default:
        // No rotation needed - keep original orientation
        break
    }
  }

  const createFilePreview = (file: File, uploadType: "upload" | "camera"): Promise<string> => {
    return new Promise(async (resolve, reject) => {
      if (file.type.startsWith("image/")) {
        try {
          const orientation = await getExifOrientation(file)
          const reader = new FileReader()
          reader.onload = (e) => {
            const img = new Image()
            img.onload = () => {
              const canvas = document.createElement("canvas")
              const ctx = canvas.getContext("2d")
              if (!ctx) {
                resolve(e.target?.result as string)
                return
              }

              // Set initial canvas size
              canvas.width = img.width
              canvas.height = img.height

              // Apply different rotation logic based on upload type
              if (uploadType === "camera") {
                // Use existing camera rotation logic
                rotateImage(canvas, ctx, orientation)
              } else {
                // For file uploads: Only apply EXIF corrections, preserve original orientation
                rotateImageForFileUpload(canvas, ctx, img, orientation)
              }

              // Draw the image
              ctx.drawImage(img, 0, 0)

              // Convert to data URL
              resolve(canvas.toDataURL("image/jpeg", 0.8))
            }
            img.onerror = reject
            img.src = e.target?.result as string
          }
          reader.onerror = reject
          reader.readAsDataURL(file)
        } catch (error) {
          // Fallback to original method if EXIF reading fails
          const reader = new FileReader()
          reader.onload = (e) => resolve(e.target?.result as string)
          reader.onerror = reject
          reader.readAsDataURL(file)
        }
      } else if (file.type === "application/pdf") {
        // Handle PDF files - create preview of first page
        try {
          if (!pdfjsLib) {
            console.warn("PDF.js not loaded, skipping PDF preview")
            resolve("") // Return empty string if PDF.js not ready
            return
          }

          // Check if we have a working worker or can process PDFs
          if (!pdfWorkerReady) {
            console.warn("PDF worker not ready, skipping PDF preview")
            resolve("") // Return empty string if worker not ready
            return
          }

          const arrayBuffer = await file.arrayBuffer()

          // Use very minimal configuration to avoid any version conflicts
          const loadingTask = pdfjsLib.getDocument({
            data: arrayBuffer,
            verbosity: 0,
            maxImageSize: 256 * 256, // Very small for preview
            disableFontFace: true,
            useSystemFonts: true,
            standardFontDataUrl: null,
            cMapUrl: null,
            cMapPacked: false,
            useWorkerFetch: false,
            isEvalSupported: false,
            disableRange: true,
            disableStream: true,
            disableAutoFetch: true,
          })

          const pdf = await loadingTask.promise
          const page = await pdf.getPage(1) // Get first page for preview

          const viewport = page.getViewport({ scale: 0.2 }) // Very small scale for preview
          const canvas = document.createElement("canvas")
          const ctx = canvas.getContext("2d")

          if (!ctx) {
            resolve("")
            return
          }

          canvas.width = viewport.width
          canvas.height = viewport.height

          await page.render({
            canvasContext: ctx,
            viewport: viewport,
          }).promise

          resolve(canvas.toDataURL("image/jpeg", 0.5))
        } catch (error) {
          console.error("PDF preview error:", error)
          resolve("") // Return empty string if PDF preview fails
        }
      } else {
        resolve("")
      }
    })
  }

  const handleFileUpload = async (
    belegId: number,
    files: FileList | null,
    type: "upload" | "camera",
    section: "fahrtkosten" | "unterkunft" | "auslagen",
  ) => {
    if (!files) return

    const newFiles: UploadedFile[] = []

    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const preview = await createFilePreview(file, type)
      newFiles.push({
        id: generateFileId(),
        file,
        type,
        preview,
      })
    }

    // Korrekte Sektion-spezifische State-Updates
    if (section === "fahrtkosten") {
      setBelege((prev) =>
        prev.map((beleg) => (beleg.id === belegId ? { ...beleg, files: [...beleg.files, ...newFiles] } : beleg)),
      )
    } else if (section === "unterkunft") {
      setUnterkunftsBelege((prev) =>
        prev.map((beleg) => (beleg.id === belegId ? { ...beleg, files: [...beleg.files, ...newFiles] } : beleg)),
      )
    } else if (section === "auslagen") {
      setAuslagenBelege((prev) =>
        prev.map((beleg) => (beleg.id === belegId ? { ...beleg, files: [...beleg.files, ...newFiles] } : beleg)),
      )
    }
  }

  const handleCameraCapture = (belegId: number, section: "fahrtkosten" | "unterkunft" | "auslagen") => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = "image/*"
    input.capture = "environment"
    input.multiple = true
    input.onchange = (e) => {
      const files = (e.target as HTMLInputElement).files
      handleFileUpload(belegId, files, "camera", section)
    }
    input.click()
  }

  const removeFile = (belegId: number, fileId: string, section: "fahrtkosten" | "unterkunft" | "auslagen") => {
    if (section === "fahrtkosten") {
      setBelege((prev) =>
        prev.map((beleg) =>
          beleg.id === belegId ? { ...beleg, files: beleg.files.filter((f) => f.id !== fileId) } : beleg,
        ),
      )
    } else if (section === "unterkunft") {
      setUnterkunftsBelege((prev) =>
        prev.map((beleg) =>
          beleg.id === belegId ? { ...beleg, files: beleg.files.filter((f) => f.id !== fileId) } : beleg,
        ),
      )
    } else if (section === "auslagen") {
      setAuslagenBelege((prev) =>
        prev.map((beleg) =>
          beleg.id === belegId ? { ...beleg, files: beleg.files.filter((f) => f.id !== fileId) } : beleg,
        ),
      )
    }
  }

  // Add this function after the existing helper functions
  const calculateBetragFromKilometer = (belegId: number, kilometer: number) => {
    let betrag = 0
    if (kilometer > 433) {
      betrag = 130
    } else {
      betrag = Math.round(kilometer * 0.3 * 100) / 100 // Round to 2 decimal places
    }

    // Update both kilometer and betrag
    setBelege((prev) =>
      prev.map((beleg) => (beleg.id === belegId ? { ...beleg, gefahreneKilometer: kilometer, betrag: betrag } : beleg)),
    )
  }

  const calculateHoursDifference = (start: string, end: string): number => {
    if (!start || !end) return 0

    const startDate = new Date(start)
    const endDate = new Date(end)

    if (endDate <= startDate) return 0

    const diffInMilliseconds = endDate.getTime() - startDate.getTime()
    const diffInHours = diffInMilliseconds / (1000 * 60 * 60)

    return Math.round(diffInHours * 100) / 100 // Round to 2 decimal places
  }

  // Berechnungsfunktionen für Verpflegungsmehraufwand
  const calculateKvxD = () => {
    let total = 0
    if (kvxD1 > 0) total += 22.4 * kvxD1 // nur Frühstück
    if (kvxD2 > 0) total += 22.4 * kvxD2 // nur Mittagessen
    if (kvxD3 > 0) total += 16.8 * kvxD3 // nur Abendessen
    if (kvxD4 > 0) total += 16.8 * kvxD4 // Frühstück + Mittagessen
    if (kvxD5 > 0) total += 5.6 * kvxD5 // Frühstück + Abendessen
    if (kvxD6 > 0) total += 5.6 * kvxD6 // Mittagessen + Abendessen
    if (kvxD7 > 0) total += 28 * kvxD7 // alle drei Mahlzeiten
    setKvxD(Math.round(total * 100) / 100)
  }

  const calculateKvxN = () => {
    let total = 0
    if (kvxN1 > 0) total += 24 * kvxN1 // nur Frühstück
    if (kvxN2 > 0) total += 24 * kvxN2 // nur Mittagessen
    if (kvxN3 > 0) total += 18 * kvxN3 // nur Abendessen
    if (kvxN4 > 0) total += 18 * kvxN4 // Frühstück + Mittagessen
    if (kvxN5 > 0) total += 6 * kvxN5 // Frühstück + Abendessen
    if (kvxN6 > 0) total += 6 * kvxN6 // Mittagessen + Abendessen
    if (kvxN7 > 0) total += 30 * kvxN7 // alle drei Mahlzeiten
    setKvxN(Math.round(total * 100) / 100)
  }

  const calculateKvxS = () => {
    let total = 0
    if (kvxS1 > 0) total += 41.6 * kvxS1 // nur Frühstück
    if (kvxS2 > 0) total += 41.6 * kvxS2 // nur Mittagessen
    if (kvxS3 > 0) total += 31.2 * kvxS3 // nur Abendessen
    if (kvxS4 > 0) total += 31.2 * kvxS4 // Frühstück + Mittagessen
    if (kvxS5 > 0) total += 10.4 * kvxS5 // Frühstück + Abendessen
    if (kvxS6 > 0) total += 10.4 * kvxS6 // Mittagessen + Abendessen
    if (kvxS7 > 0) total += 52.4 * kvxS7 // alle drei Mahlzeiten
    setKvxS(Math.round(total * 100) / 100)
  }

  // Füge diese Hilfsfunktionen nach den bestehenden Berechnungsfunktionen hinzu:

  // Löschfunktionen für alle Eingabelisten
  const clearKvxD = () => {
    setKvxD1(0)
    setKvxD2(0)
    setKvxD3(0)
    setKvxD4(0)
    setKvxD5(0)
    setKvxD6(0)
    setKvxD7(0)
    setKvxD(0)
  }

  const clearKvxN = () => {
    setKvxN1(0)
    setKvxN2(0)
    setKvxN3(0)
    setKvxN4(0)
    setKvxN5(0)
    setKvxN6(0)
    setKvxN7(0)
    setKvxN(0)
  }

  const clearKvxS = () => {
    setKvxS1(0)
    setKvxS2(0)
    setKvxS3(0)
    setKvxS4(0)
    setKvxS5(0)
    setKvxS6(0)
    setKvxS7(0)
    setKvxS(0)
  }

  // Berechne Gesamttage der Reise
  const calculateTotalTravelDays = (startDate: string, endDate: string): number => {
    if (!startDate || !endDate) return 0

    const start = new Date(startDate)
    const end = new Date(endDate)

    if (end <= start) return 0

    // Berechne die Differenz in Millisekunden
    const diffInMilliseconds = end.getTime() - start.getTime()

    // Konvertiere zu Tagen (ohne Rundung)
    const diffInDays = diffInMilliseconds / (1000 * 60 * 60 * 24)

    // Jeder angefangene Tag zählt als ganzer Tag
    // Wenn die Differenz größer als 0 ist, runde auf zur nächsten ganzen Zahl
    return Math.ceil(diffInDays)
  }

  // Berechne Gesamtzahl der KVX-Tage
  const calculateTotalKvxDays = (): number => {
    let totalDays = 0

    // Deutschland
    totalDays += kvxD1 + kvxD2 + kvxD3 + kvxD4 + kvxD5 + kvxD6 + kvxD7

    // Namibia
    totalDays += kvxN1 + kvxN2 + kvxN3 + kvxN4 + kvxN5 + kvxN6 + kvxN7

    // Simbabwe
    totalDays += kvxS1 + kvxS2 + kvxS3 + kvxS4 + kvxS5 + kvxS6 + kvxS7

    return totalDays
  }

  // Validiere KVX-Tage gegen Reisetage
  const validateKvxDays = () => {
    const totalTravelDays = calculateTotalTravelDays(reisebeginn, reiseende)
    const totalKvxDays = calculateTotalKvxDays()

    if (totalTravelDays > 0 && totalKvxDays > totalTravelDays) {
      setKvxValidationError(
        "Die Zahl deiner Tage für die Erstattung der Verpflegungsmehrkosten ist größer als die Zahl deiner Reisetage. Korrigiere deine Einträge.",
      )
    } else {
      setKvxValidationError("")
    }
  }

  // Calculate total costs whenever belege changes
  useEffect(() => {
    const total = belege.reduce((sum, beleg) => sum + (beleg.betrag || 0), 0)
    setGesamtkosten(total)
  }, [belege])

  // Calculate total accommodation costs whenever unterkunftsBelege changes
  useEffect(() => {
    const total = unterkunftsBelege.reduce((sum, beleg) => sum + (beleg.betrag || 0), 0)
    setGesamtUnterkunftskosten(total)
  }, [unterkunftsBelege])

  // Calculate total auslagen costs whenever auslagenBelege changes
  useEffect(() => {
    const total = auslagenBelege.reduce((sum, beleg) => sum + (beleg.betrag || 0), 0)
    setGesamtAuslagenkosten(total)
  }, [auslagenBelege])

  // Add this useEffect after the existing useEffect for gesamtkosten calculation
  const validateDates = (startDate: string, endDate: string) => {
    if (!startDate || !endDate) {
      setDateValidationError("")
      return true
    }

    const start = new Date(startDate)
    const end = new Date(endDate)

    if (end < start) {
      setDateValidationError("Das Datum Reiseende darf nicht vor dem Datum Reisebeginn liegen.")
      return false
    }

    setDateValidationError("")
    return true
  }

  // Ersetze das bestehende useEffect für Datums-Validierung mit:
  useEffect(() => {
    const isValid = validateDates(reisebeginn, reiseende)
    if (isValid) {
      const hours = calculateHoursDifference(reisebeginn, reiseende)
      setAnzahlStunden(hours)

      // Validiere KVX-Tage nach Datums-Update
      validateKvxDays()
    } else {
      setAnzahlStunden(0)
      setKvxValidationError("")
    }
  }, [reisebeginn, reiseende])

  // Füge ein neues useEffect hinzu für KVX-Validierung bei Änderung der KVX-Werte:
  useEffect(() => {
    validateKvxDays()
  }, [
    kvxD1,
    kvxD2,
    kvxD3,
    kvxD4,
    kvxD5,
    kvxD6,
    kvxD7,
    kvxN1,
    kvxN2,
    kvxN3,
    kvxN4,
    kvxN5,
    kvxN6,
    kvxN7,
    kvxS1,
    kvxS2,
    kvxS3,
    kvxS4,
    kvxS5,
    kvxS6,
    kvxS7,
    reisebeginn,
    reiseende,
  ])

  // Calculate GVM whenever KVX values change
  useEffect(() => {
    const total = kvxD + kvxN + kvxS
    setGvm(Math.round(total * 100) / 100)
  }, [kvxD, kvxN, kvxS])

  // Replace the existing generatePDF function with these two separate functions:

  const createPDF = async () => {
    setPdfStatus("creating")
    setPdfError("")
    setPdfBlob(null)

    try {
      // DIN A4 Format: 210 x 297 mm
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      })

      // Seitenränder definieren
      const margin = 20 // mm
      const pageWidth = 210 // mm
      const contentWidth = pageWidth - 2 * margin

      // SEITE 1: Informationen + Gesamtsumme
      // Titel
      doc.setFontSize(16)
      doc.setFont("helvetica", "bold")
      doc.text("Erstattung von Reise-, Fahrt- und Auslagekosten. Stiftung steps for children", margin, margin)

      // Untertitel
      doc.setFontSize(10)
      doc.setFont("helvetica", "normal")
      doc.text("Erfasse alle Kosten mit zugehörigen Belegen für die PDF-Erstellung.", margin, margin + 7)

      // Abschnitt: Informationen
      let yPos = margin + 15
      doc.setFontSize(12)
      doc.setFont("helvetica", "bold")
      doc.text("Informationen", margin, yPos)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)

      // Informationen in 3 Spalten
      yPos += 8
      const infoStartY = yPos
      const columnWidth = contentWidth / 3

      // Spalte 1
      doc.text("Projekt:", margin, yPos)
      doc.text(projekt || "_".repeat(20), margin + 25, yPos)
      yPos += 7
      doc.text("Datum Reisebeginn:", margin, yPos)
      doc.text(reisebeginn ? new Date(reisebeginn).toLocaleDateString("de-DE") : "_".repeat(10), margin + 40, yPos)
      yPos += 7
      doc.text("Anzahl Tage (berechnet):", margin, yPos)
      doc.text(calculateTotalTravelDays(reisebeginn, reiseende).toString(), margin + 50, yPos)

      // Spalte 2
      yPos = infoStartY
      const col2X = margin + columnWidth
      doc.text("Erstellt:", col2X, yPos)
      doc.text(erstellt, col2X + 25, yPos)
      yPos += 7
      doc.text("Datum Reiseende:", col2X, yPos)
      doc.text(reiseende ? new Date(reiseende).toLocaleDateString("de-DE") : "_".repeat(10), col2X + 35, yPos)

      // Spalte 3
      yPos = infoStartY
      const col3X = margin + columnWidth * 2
      doc.text("Name:", col3X, yPos)
      doc.text(name || "_".repeat(20), col3X + 20, yPos)
      yPos += 7
      doc.text("Anzahl Stunden:", col3X, yPos)
      doc.text(anzahlStunden.toString(), col3X + 35, yPos)

      // Horizontale Linie nach Informationen
      yPos = infoStartY + 25
      doc.setDrawColor(100, 100, 100)
      doc.line(margin, yPos, pageWidth - margin, yPos)

      // Gesamtsumme direkt unter Informationen
      yPos += 15
      doc.setFontSize(14)
      doc.setFont("helvetica", "bold")
      doc.text("SUMME GESAMTKOSTEN:", margin, yPos)
      doc.text(
        `${(gesamtkosten + gvm + gesamtUnterkunftskosten + gesamtAuslagenkosten).toFixed(2)} €`,
        pageWidth - margin - 30,
        yPos,
        { align: "right" },
      )

      // Anlagen Hinweis
      yPos += 15
      doc.setFontSize(10)
      doc.setFont("helvetica", "normal")
      doc.text(`ANLAGEN: ${getTotalAttachments()} Belege auf den folgenden Seiten`, margin, yPos)

      // Funktion zur Berechnung der Gesamtanzahl der Anhänge
      function getTotalAttachments() {
        let total = 0
        belege.forEach((beleg) => (total += beleg.files.length))
        unterkunftsBelege.forEach((beleg) => (total += beleg.files.length))
        auslagenBelege.forEach((beleg) => (total += beleg.files.length))
        return total
      }

      // Unterschrift hinzufügen falls vorhanden
      if (signature) {
        yPos += 20
        doc.setFont("helvetica", "bold")
        doc.text("UNTERSCHRIFT:", margin, yPos)

        // Unterschrift als Bild hinzufügen
        try {
          doc.addImage(signature, "PNG", margin, yPos + 5, 60, 20)
        } catch (error) {
          console.warn("Fehler beim Hinzufügen der Unterschrift:", error)
        }

        // Add bank transfer request text after signature
        yPos += 30
        doc.setFont("helvetica", "normal")
        doc.setFontSize(10)
        doc.text(
          "Bitte die verauslagte 'Summe Gesamtkosten' auf das von mir hinterlegte Bankkonto überweisen",
          margin,
          yPos,
        )
      }

      // SEITE 2: Fahrtkosten (FKX)
      if (gesamtkosten > 0) {
        doc.addPage()
        yPos = margin

        // Titel Seite 2
        doc.setFontSize(16)
        doc.setFont("helvetica", "bold")
        doc.text("Fahrtkosten (FKX)", margin, yPos)
        doc.setFont("helvetica", "normal")
        doc.setFontSize(10)

        yPos += 15

        // Fahrtkosten nach Typ aufschlüsseln
        const fahrkostenByType = {
          "Eigener PKW": { betrag: 0, kilometer: 0 },
          Mietwagen: { betrag: 0 },
          "Öffentliche Verkehrsmittel": { betrag: 0 },
          Parkgebühren: { betrag: 0 },
          Flugzeug: { betrag: 0 },
          Taxi: { betrag: 0 },
        }

        belege.forEach((beleg) => {
          if (beleg.fahrtkosten && beleg.betrag > 0) {
            const label = getFahrkostenLabel(beleg.fahrtkosten)
            if (label) {
              if (label === "Eigener PKW") {
                fahrkostenByType[label].betrag += beleg.betrag
                fahrkostenByType[label].kilometer += beleg.gefahreneKilometer
              } else {
                fahrkostenByType[label].betrag += beleg.betrag
              }
            }
          }
        })

        // Fahrtkosten Details anzeigen
        Object.entries(fahrkostenByType).forEach(([type, data]) => {
          if (type === "Eigener PKW" && data.betrag > 0) {
            doc.setFont("helvetica", "bold")
            doc.text(`${type}:`, margin, yPos)
            doc.setFont("helvetica", "normal")
            doc.text(`Gefahrene Kilometer: ${data.kilometer}`, margin + 5, yPos + 7)
            doc.text(`Betrag: ${data.betrag.toFixed(2)} €`, margin + 5, yPos + 14)
            yPos += 25
          } else if (data.betrag > 0) {
            doc.setFont("helvetica", "bold")
            doc.text(`${type}:`, margin, yPos)
            doc.setFont("helvetica", "normal")
            doc.text(`Betrag: ${data.betrag.toFixed(2)} €`, margin + 5, yPos + 7)
            yPos += 20
          }
        })

        // Fahrtkosten Gesamt
        yPos += 10
        doc.setFont("helvetica", "bold")
        doc.setFontSize(12)
        doc.text("FAHRTKOSTEN GESAMT:", margin, yPos)
        doc.text(`${gesamtkosten.toFixed(2)} €`, pageWidth - margin - 30, yPos, { align: "right" })
      }

      // SEITE 3: Verpflegungsmehraufwand (KVX) - nur wenn Kosten > 0
      if (gvm > 0) {
        doc.addPage()
        yPos = margin

        // Titel Seite 3
        doc.setFontSize(16)
        doc.setFont("helvetica", "bold")
        doc.text("Verpflegungsmehraufwand (KVX)", margin, yPos)
        doc.setFont("helvetica", "normal")
        doc.setFontSize(10)

        yPos += 15

        // Verpflegungsmehraufwand Details
        doc.setFont("helvetica", "bold")
        doc.text("Kosten nach Ländern:", margin, yPos)
        doc.setFont("helvetica", "normal")
        yPos += 10

        doc.text("Deutschland:", margin, yPos)
        doc.text(`${kvxD.toFixed(2)} €`, margin + 60, yPos)
        yPos += 7
        doc.text("Namibia:", margin, yPos)
        doc.text(`${kvxN.toFixed(2)} €`, margin + 60, yPos)
        yPos += 7
        doc.text("Simbabwe:", margin, yPos)
        doc.text(`${kvxS.toFixed(2)} €`, margin + 60, yPos)

        // KVX Tage Aufschlüsselung
        yPos += 15
        doc.setFont("helvetica", "bold")
        doc.text("Tage-Aufschlüsselung:", margin, yPos)
        doc.setFont("helvetica", "normal")
        yPos += 10

        doc.text("Tage Deutschland:", margin, yPos)
        doc.text(`${kvxD1 + kvxD2 + kvxD3 + kvxD4 + kvxD5 + kvxD6 + kvxD7}`, margin + 60, yPos)
        yPos += 7
        doc.text("Tage Namibia:", margin, yPos)
        doc.text(`${kvxN1 + kvxN2 + kvxN3 + kvxN4 + kvxN5 + kvxN6 + kvxN7}`, margin + 60, yPos)
        yPos += 7
        doc.text("Tage Simbabwe:", margin, yPos)
        doc.text(`${kvxS1 + kvxS2 + kvxS3 + kvxS4 + kvxS5 + kvxS6 + kvxS7}`, margin + 60, yPos)

        // Detaillierte Aufschlüsselung Deutschland
        if (kvxD > 0) {
          yPos += 20
          doc.setFont("helvetica", "bold")
          doc.text("Deutschland - Detailaufschlüsselung:", margin, yPos)
          doc.setFont("helvetica", "normal")
          yPos += 10

          if (kvxD1 > 0) {
            doc.text(`Nur Frühstück: ${kvxD1} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxD2 > 0) {
            doc.text(`Nur Mittagessen: ${kvxD2} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxD3 > 0) {
            doc.text(`Nur Abendessen: ${kvxD3} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxD4 > 0) {
            doc.text(`Frühstück + Mittagessen: ${kvxD4} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxD5 > 0) {
            doc.text(`Frühstück + Abendessen: ${kvxD5} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxD6 > 0) {
            doc.text(`Mittagessen + Abendessen: ${kvxD6} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxD7 > 0) {
            doc.text(`Alle drei Mahlzeiten: ${kvxD7} Tage`, margin, yPos)
            yPos += 5
          }
        }

        // Detaillierte Aufschlüsselung Namibia
        if (kvxN > 0) {
          yPos += 15
          doc.setFont("helvetica", "bold")
          doc.text("Namibia - Detailaufschlüsselung:", margin, yPos)
          doc.setFont("helvetica", "normal")
          yPos += 10

          if (kvxN1 > 0) {
            doc.text(`Nur Frühstück: ${kvxN1} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxN2 > 0) {
            doc.text(`Nur Mittagessen: ${kvxN2} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxN3 > 0) {
            doc.text(`Nur Abendessen: ${kvxN3} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxN4 > 0) {
            doc.text(`Frühstück + Mittagessen: ${kvxN4} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxN5 > 0) {
            doc.text(`Frühstück + Abendessen: ${kvxN5} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxN6 > 0) {
            doc.text(`Mittagessen + Abendessen: ${kvxN6} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxN7 > 0) {
            doc.text(`Alle drei Mahlzeiten: ${kvxN7} Tage`, margin, yPos)
            yPos += 5
          }
        }

        // Detaillierte Aufschlüsselung Simbabwe
        if (kvxS > 0) {
          yPos += 15
          doc.setFont("helvetica", "bold")
          doc.text("Simbabwe - Detailaufschlüsselung:", margin, yPos)
          doc.setFont("helvetica", "normal")
          yPos += 10

          if (kvxS1 > 0) {
            doc.text(`Nur Frühstück: ${kvxS1} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxS2 > 0) {
            doc.text(`Nur Mittagessen: ${kvxS2} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxS3 > 0) {
            doc.text(`Nur Abendessen: ${kvxS3} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxS4 > 0) {
            doc.text(`Frühstück + Mittagessen: ${kvxS4} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxS5 > 0) {
            doc.text(`Frühstück + Abendessen: ${kvxS5} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxS6 > 0) {
            doc.text(`Mittagessen + Abendessen: ${kvxS6} Tage`, margin, yPos)
            yPos += 5
          }
          if (kvxS7 > 0) {
            doc.text(`Alle drei Mahlzeiten: ${kvxS7} Tage`, margin, yPos)
            yPos += 5
          }
        }

        // Verpflegungsmehraufwand Gesamt
        yPos += 15
        doc.setFont("helvetica", "bold")
        doc.setFontSize(12)
        doc.text("VERPFLEGUNGSMEHRAUFWAND GESAMT:", margin, yPos)
        doc.text(`${gvm.toFixed(2)} €`, pageWidth - margin - 30, yPos, { align: "right" })
      }

      // SEITE 4: Unterkunft (UVX) - nur wenn Kosten > 0
      if (gesamtUnterkunftskosten > 0) {
        doc.addPage()
        yPos = margin

        // Titel Seite 4
        doc.setFontSize(16)
        doc.setFont("helvetica", "bold")
        doc.text("Unterkunft (UVX)", margin, yPos)
        doc.setFont("helvetica", "normal")
        doc.setFontSize(10)

        yPos += 15

        // Unterkunfts-Belege
        let unterkunftCount = 0

        unterkunftsBelege.forEach((beleg, index) => {
          if (beleg.unterkunftsart && beleg.betrag > 0) {
            unterkunftCount++
            doc.setFont("helvetica", "bold")
            doc.text(`Beleg ${beleg.id - 200}:`, margin, yPos)
            doc.setFont("helvetica", "normal")
            doc.text(`Typ: ${getUnterkunftsLabel(beleg.unterkunftsart)}`, margin + 5, yPos + 7)
            if (beleg.sonstigeBezeichnung) {
              doc.text(`Bezeichnung: ${beleg.sonstigeBezeichnung}`, margin + 5, yPos + 14)
              yPos += 7
            }
            doc.text(`Betrag: ${beleg.betrag.toFixed(2)} €`, margin + 5, yPos + 14)
            doc.text(`Anhänge: ${beleg.files.length}`, margin + 5, yPos + 21)
            yPos += 35
          }
        })

        // Unterkunft Gesamt
        yPos += 10
        doc.setFont("helvetica", "bold")
        doc.setFontSize(12)
        doc.text("UNTERKUNFTSKOSTEN GESAMT:", margin, yPos)
        doc.text(`${gesamtUnterkunftskosten.toFixed(2)} €`, pageWidth - margin - 30, yPos, { align: "right" })
      }

      // SEITE 5: Auslagen (AVX) - nur wenn Kosten > 0
      if (gesamtAuslagenkosten > 0) {
        doc.addPage()
        yPos = margin

        // Titel Seite 5
        doc.setFontSize(16)
        doc.setFont("helvetica", "bold")
        doc.text("Auslagen (AVX)", margin, yPos)
        doc.setFont("helvetica", "normal")
        doc.setFontSize(10)

        yPos += 15

        // Auslagen-Belege
        let auslagenCount = 0

        auslagenBelege.forEach((beleg, index) => {
          if (beleg.auslagenart && beleg.betrag > 0) {
            auslagenCount++
            doc.setFont("helvetica", "bold")
            doc.text(`Beleg ${beleg.id - 300}:`, margin, yPos)
            doc.setFont("helvetica", "normal")
            doc.text(`Typ: ${getAuslagenLabel(beleg.auslagenart)}`, margin + 5, yPos + 7)
            if (beleg.sonstigeBezeichnung) {
              doc.text(`Bezeichnung: ${beleg.sonstigeBezeichnung}`, margin + 5, yPos + 14)
              yPos += 7
            }
            doc.text(`Betrag: ${beleg.betrag.toFixed(2)} €`, margin + 5, yPos + 14)
            doc.text(`Anhänge: ${beleg.files.length}`, margin + 5, yPos + 21)
            yPos += 35
          }
        })

        // Auslagen Gesamt
        yPos += 10
        doc.setFont("helvetica", "bold")
        doc.setFontSize(12)
        doc.text("AUSLAGEN GESAMT:", margin, yPos)
        doc.text(`${gesamtAuslagenkosten.toFixed(2)} €`, pageWidth - margin - 30, yPos, { align: "right" })
      }

      // Rest des Codes für die Belegseiten bleibt unverändert
      // Add PDF pages to PDF document with improved error handling
      const addPDFToPDF = (file: File, title: string): Promise<void> => {
        return new Promise(async (resolve, reject) => {
          try {
            if (!pdfjsLib || !pdfWorkerReady) {
              console.warn("PDF.js not ready, skipping PDF processing for:", title)
              resolve() // Continue without processing this PDF
              return
            }

            const arrayBuffer = await file.arrayBuffer()

            // Use minimal configuration to avoid version conflicts
            const loadingTask = pdfjsLib.getDocument({
              data: arrayBuffer,
              verbosity: 0,
              maxImageSize: 1024 * 1024,
              disableFontFace: true,
              useSystemFonts: true,
              standardFontDataUrl: null,
              cMapUrl: null,
              cMapPacked: false,
              useWorkerFetch: false,
              isEvalSupported: false,
              disableRange: true,
              disableStream: true,
              disableAutoFetch: true,
            })

            const pdf = await loadingTask.promise

            for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
              const page = await pdf.getPage(pageNum)
              const viewport = page.getViewport({ scale: 1.0 }) // Reduced scale

              const canvas = document.createElement("canvas")
              const ctx = canvas.getContext("2d")

              if (!ctx) {
                console.warn("Could not get canvas context for PDF page")
                continue
              }

              canvas.width = viewport.width
              canvas.height = viewport.height

              await page.render({
                canvasContext: ctx,
                viewport: viewport,
              }).promise

              // Add new page for each PDF page
              doc.addPage()

              // Add title for the PDF page
              doc.setFontSize(14)
              const pageTitle = pdf.numPages > 1 ? `${title} - Seite ${pageNum}` : title
              doc.text(pageTitle, 20, 20)

              // Calculate image dimensions to fit on page
              const pageWidth = doc.internal.pageSize.getWidth()
              const pageHeight = doc.internal.pageSize.getHeight()
              const maxWidth = pageWidth - 40 // 20px margin on each side
              const maxHeight = pageHeight - 60 // Space for title and margins

              let imgWidth = canvas.width
              let imgHeight = canvas.height

              // Scale image to fit page while maintaining aspect ratio
              const widthRatio = maxWidth / imgWidth
              const heightRatio = maxHeight / imgHeight
              const ratio = Math.min(widthRatio, heightRatio)

              imgWidth *= ratio
              imgHeight *= ratio

              // Center image on page
              const x = (pageWidth - imgWidth) / 2
              const y = 40 // Below title

              // Add the rendered PDF page as image
              doc.addImage(canvas.toDataURL("image/jpeg", 0.7), "JPEG", x, y, imgWidth, imgHeight)
            }

            resolve()
          } catch (error) {
            console.error("PDF processing error for", title, ":", error)
            // Continue with other files even if one PDF fails
            resolve()
          }
        })
      }

      // Add images as separate pages with proper orientation
      const addImageToPDF = (file: File, title: string, uploadType: "upload" | "camera"): Promise<void> => {
        return new Promise(async (resolve, reject) => {
          try {
            const orientation = await getExifOrientation(file)
            const reader = new FileReader()
            reader.onload = (e) => {
              try {
                const img = new Image()
                img.crossOrigin = "anonymous"
                img.onload = () => {
                  // Create canvas for proper orientation
                  const canvas = document.createElement("canvas")
                  const ctx = canvas.getContext("2d")
                  if (!ctx) {
                    console.warn("Could not get canvas context for image")
                    resolve()
                    return
                  }

                  // Set initial canvas size
                  canvas.width = img.width
                  canvas.height = img.height

                  // Apply rotation based on upload type
                  if (uploadType === "camera") {
                    rotateImage(canvas, ctx, orientation)
                  } else {
                    rotateImageForFileUpload(canvas, ctx, img, orientation)
                  }

                  // Draw the image
                  ctx.drawImage(img, 0, 0)

                  // Add new page for each image
                  doc.addPage()

                  // Add title for the image page
                  doc.setFontSize(14)
                  doc.text(title, 20, 20)

                  // Calculate image dimensions to fit on page
                  const pageWidth = doc.internal.pageSize.getWidth()
                  const pageHeight = doc.internal.pageSize.getHeight()
                  const maxWidth = pageWidth - 40 // 20px margin on each side
                  const maxHeight = pageHeight - 60 // Space for title and margins

                  let imgWidth = canvas.width
                  let imgHeight = canvas.height

                  // Scale image to fit page while maintaining aspect ratio
                  const widthRatio = maxWidth / imgWidth
                  const heightRatio = maxHeight / imgHeight
                  const ratio = Math.min(widthRatio, heightRatio)

                  imgWidth *= ratio
                  imgHeight *= ratio

                  // Center image on page
                  const x = (pageWidth - imgWidth) / 2
                  const y = 40 // Below title

                  // Use the corrected canvas data
                  doc.addImage(canvas.toDataURL("image/jpeg", 0.8), "JPEG", x, y, imgWidth, imgHeight)
                  resolve()
                }
                img.onerror = () => {
                  console.warn("Failed to load image:", title)
                  resolve() // Continue with other files
                }
                img.src = e.target?.result as string
              } catch (error) {
                console.error("Image processing error:", error)
                resolve() // Continue with other files
              }
            }
            reader.onerror = () => {
              console.warn("Failed to read file:", title)
              resolve() // Continue with other files
            }
            reader.readAsDataURL(file)
          } catch (error) {
            console.error("File processing error:", error)
            resolve() // Continue with other files
          }
        })
      }

      // Process all fahrtkosten files (images and PDFs)
      for (const beleg of belege) {
        if (beleg.fahrtkosten && beleg.betrag > 0) {
          for (let i = 0; i < beleg.files.length; i++) {
            const uploadedFile = beleg.files[i]
            const uploadType = uploadedFile.type === "camera" ? "Kameraaufnahme" : "Dateiupload"

            if (uploadedFile.file.type.startsWith("image/")) {
              await addImageToPDF(
                uploadedFile.file,
                `Fahrtkosten Beleg ${beleg.id - 100} - ${getFahrkostenLabel(beleg.fahrtkosten)} - ${uploadType} ${i + 1}`,
                uploadedFile.type,
              )
            } else if (uploadedFile.file.type === "application/pdf") {
              await addPDFToPDF(
                uploadedFile.file,
                `Fahrtkosten Beleg ${beleg.id - 100} - ${getFahrkostenLabel(beleg.fahrtkosten)} - ${uploadType} ${i + 1}`,
              )
            }
          }
        }
      }

      // Process all unterkunfts files (images and PDFs)
      for (const beleg of unterkunftsBelege) {
        if (beleg.unterkunftsart && beleg.betrag > 0) {
          for (let i = 0; i < beleg.files.length; i++) {
            const uploadedFile = beleg.files[i]
            const uploadType = uploadedFile.type === "camera" ? "Kameraaufnahme" : "Dateiupload"

            if (uploadedFile.file.type.startsWith("image/")) {
              await addImageToPDF(
                uploadedFile.file,
                `Unterkunfts Beleg ${beleg.id - 200} - ${getUnterkunftsLabel(beleg.unterkunftsart)} - ${uploadType} ${i + 1}`,
                uploadedFile.type,
              )
            } else if (uploadedFile.file.type === "application/pdf") {
              await addPDFToPDF(
                uploadedFile.file,
                `Unterkunfts Beleg ${beleg.id - 200} - ${getUnterkunftsLabel(beleg.unterkunftsart)} - ${uploadType} ${i + 1}`,
              )
            }
          }
        }
      }

      // Process all auslagen files (images and PDFs)
      for (const beleg of auslagenBelege) {
        if (beleg.auslagenart && beleg.betrag > 0) {
          for (let i = 0; i < beleg.files.length; i++) {
            const uploadedFile = beleg.files[i]
            const uploadType = uploadedFile.type === "camera" ? "Kameraaufnahme" : "Dateiupload"

            if (uploadedFile.file.type.startsWith("image/")) {
              await addImageToPDF(
                uploadedFile.file,
                `Auslagen Beleg ${beleg.id - 300} - ${getAuslagenLabel(beleg.auslagenart)} - ${uploadType} ${i + 1}`,
                uploadedFile.type,
              )
            } else if (uploadedFile.file.type === "application/pdf") {
              await addPDFToPDF(
                uploadedFile.file,
                `Auslagen Beleg ${beleg.id - 300} - ${getAuslagenLabel(beleg.auslagenart)} - ${uploadType} ${i + 1}`,
              )
            }
          }
        }
      }

      // Create blob instead of saving directly
      const pdfOutput = doc.output("blob")
      setPdfBlob(pdfOutput)
      setPdfStatus("ready")
    } catch (error) {
      console.error("Fehler beim Erstellen des PDFs:", error)
      setPdfError("Fehler beim Erstellen des PDFs. Bitte versuchen Sie es erneut.")
      setPdfStatus("error")
    }
  }

  const downloadPDF = async () => {
    if (!pdfBlob) return

    // Detect if user is on mobile device
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)

    if (isMobile) {
      try {
        // Try Web Share API first (modern mobile browsers)
        if (navigator.share && navigator.canShare) {
          const file = new File([pdfBlob], generateFileName(), { type: "application/pdf" })

          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: "Reisekostenabrechnung",
              text: "Ihre Reisekostenabrechnung als PDF",
              files: [file],
            })
            return
          }
        }

        // Fallback for mobile: Open blob URL in new tab/window
        // This allows user to choose save location via browser's save dialog
        const url = URL.createObjectURL(pdfBlob)
        const newWindow = window.open(url, "_blank")

        if (newWindow) {
          // Clean up URL after a delay
          setTimeout(() => {
            URL.revokeObjectURL(url)
          }, 10000)
        } else {
          // If popup blocked, create a download link
          const link = document.createElement("a")
          link.href = url
          link.download = generateFileName()
          link.style.display = "none"
          document.body.appendChild(link)

          // Trigger click with user interaction
          link.click()

          // Clean up
          setTimeout(() => {
            document.body.removeChild(link)
            URL.revokeObjectURL(url)
          }, 100)
        }
      } catch (error) {
        console.error("Mobile download failed:", error)
        // Final fallback: traditional download
        const url = URL.createObjectURL(pdfBlob)
        const link = document.createElement("a")
        link.href = url
        link.download = generateFileName()
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
      }
    } else {
      // Desktop: Use traditional download method
      const url = URL.createObjectURL(pdfBlob)
      const link = document.createElement("a")
      link.href = url
      link.download = generateFileName()
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }
  }

  // Add this helper function after downloadPDF
  const openPDFInNewTab = () => {
    if (pdfBlob) {
      const url = URL.createObjectURL(pdfBlob)
      const newWindow = window.open(url, "_blank")
      if (newWindow) {
        newWindow.document.title = "Reisekostenabrechnung.pdf"
        // Clean up URL after delay
        setTimeout(() => {
          URL.revokeObjectURL(url)
        }, 30000)
      }
    }
  }

  // Generate dynamic filename based on name and current date
  const generateFileName = () => {
    const currentDate = new Date().toLocaleDateString("de-DE").replace(/\./g, "-")
    const cleanName = name.trim().replace(/[^a-zA-Z0-9äöüÄÖÜß]/g, "_") || "Unbekannt"
    return `Erstattung_${cleanName}_${currentDate}.pdf`
  }

  // Signature Pad Component
  const SignaturePad = () => {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const [isDrawing, setIsDrawing] = useState(false)

    const startDrawing = (e: React.TouchEvent | React.MouseEvent) => {
      setIsDrawing(true)
      const canvas = canvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX
      const clientY = "touches" in e ? e.touches[0].clientY : e.clientY

      const x = clientX - rect.left
      const y = clientY - rect.top

      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.beginPath()
        ctx.moveTo(x, y)
      }
    }

    const draw = (e: React.TouchEvent | React.MouseEvent) => {
      if (!isDrawing) return
      e.preventDefault()

      const canvas = canvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX
      const clientY = "touches" in e ? e.touches[0].clientY : e.clientY

      const x = clientX - rect.left
      const y = clientY - rect.top

      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.lineTo(x, y)
        ctx.stroke()
      }
    }

    const stopDrawing = () => {
      setIsDrawing(false)
    }

    const clearSignature = () => {
      const canvas = canvasRef.current
      if (!canvas) return

      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
      }
    }

    const saveSignature = () => {
      const canvas = canvasRef.current
      if (!canvas) return

      const dataURL = canvas.toDataURL("image/png")
      setSignature(dataURL)
      setIsSignaturePadOpen(false)
    }

    useEffect(() => {
      const canvas = canvasRef.current
      if (!canvas) return

      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.strokeStyle = "#000000"
        ctx.lineWidth = 2
        ctx.lineCap = "round"
        ctx.lineJoin = "round"
      }
    }, [])

    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg p-6 w-full max-w-md">
          <h3 className="text-lg font-semibold mb-4">Unterschrift</h3>

          <div className="border-2 border-gray-300 rounded-lg mb-4">
            <canvas
              ref={canvasRef}
              width={300}
              height={150}
              className="w-full h-32 touch-none"
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
            />
          </div>

          <p className="text-sm text-gray-600 mb-4">Unterschreiben Sie mit dem Finger oder Stift auf dem Bildschirm</p>

          <div className="flex space-x-2">
            <Button onClick={clearSignature} variant="outline" className="flex-1 bg-transparent">
              Löschen
            </Button>
            <Button onClick={() => setIsSignaturePadOpen(false)} variant="outline" className="flex-1">
              Abbrechen
            </Button>
            <Button onClick={saveSignature} className="flex-1">
              Speichern
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // Aktualisiere die isFormValid Bedingung:
  const isFormValid =
    projekt.trim() !== "" && name.trim() !== "" && dateValidationError === "" && kvxValidationError === ""

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl font-bold">
            Erstattung von Reise-, Fahrt- und Auslagekosten. Stiftung steps for children
          </CardTitle>
          <CardDescription>Erfasse alle Kosten mit zugehörigen Belegen für die PDF-Erstellung.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-8">
          {/* Info Section */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Informationen</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="projekt">Projekt *</Label>
                <Input
                  id="projekt"
                  value={projekt}
                  onChange={(e) => setProjekt(e.target.value)}
                  placeholder="Projektname eingeben"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="erstellt">Erstellt</Label>
                <Input id="erstellt" value={erstellt} disabled className="bg-gray-50" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ihr Name"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="summeGesamtkosten">Summe Gesamtkosten (berechnet)</Label>
                <Input
                  id="summeGesamtkosten"
                  type="number"
                  value={(gesamtkosten + gvm + gesamtUnterkunftskosten + gesamtAuslagenkosten).toFixed(2)}
                  disabled
                  className="bg-gray-50 font-semibold text-lg"
                  placeholder="Automatisch berechnet"
                />
              </div>
            </div>
          </div>

          {/* Fahrtkosten Section */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Fahrtkosten (FKX)</h3>
              <Button
                variant="outline"
                onClick={() => setShowFahrtkosten(!showFahrtkosten)}
                className="flex items-center gap-2"
              >
                {showFahrtkosten ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                {showFahrtkosten ? "Schließen" : "Öffnen"}
              </Button>
            </div>

            {showFahrtkosten && (
              <>
                <div className="space-y-4">
                  <Label className="text-base font-medium">Belege Fahrtkosten</Label>

                  {belege.map((beleg) => (
                    <Card key={beleg.id} className="p-4">
                      <div className="space-y-4">
                        <Label className="text-sm font-medium">Belegbilder {beleg.id - 100}</Label>

                        <div className="space-y-3">
                          <div className="space-y-2">
                            <Label htmlFor={`fahrtkosten-${beleg.id}`}>Fahrtkosten</Label>
                            <Select
                              value={beleg.fahrtkosten}
                              onValueChange={(value) => updateBeleg(beleg.id, "fahrtkosten", value)}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Fahrtkosten-Typ auswählen" />
                              </SelectTrigger>
                              <SelectContent>
                                {fahrtkostenOptions.map((option) => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {beleg.fahrtkosten && (
                            <div className="space-y-4">
                              <Label className="text-sm font-medium">{getFahrkostenLabel(beleg.fahrtkosten)}</Label>

                              {/* Upload Section */}
                              <div className="space-y-4">
                                {/* Gefahrene Kilometer - nur bei Eigener PKW */}
                                {beleg.fahrtkosten === "FKE" && (
                                  <div className="space-y-2">
                                    <Label htmlFor={`kilometer-${beleg.id}`}>Gefahrene Kilometer</Label>
                                    <p className="text-xs text-gray-500">
                                      Automatische Berechnung: Kilometer × 0,3€ (max. 130€ ab 433km)
                                    </p>
                                    <Input
                                      id={`kilometer-${beleg.id}`}
                                      type="number"
                                      step="1"
                                      min="0"
                                      value={beleg.gefahreneKilometer || ""}
                                      onChange={(e) => {
                                        const km = Number.parseFloat(e.target.value) || 0
                                        calculateBetragFromKilometer(beleg.id, km)
                                      }}
                                      placeholder="0"
                                    />
                                  </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  {/* Betrag - erste Spalte */}
                                  <div className="space-y-2">
                                    <Label htmlFor={`betrag-${beleg.id}`}>Betrag</Label>
                                    <p className="text-xs text-gray-500">
                                      {beleg.fahrtkosten === "FKE"
                                        ? "Wird automatisch berechnet"
                                        : "Ohne Eingabe Betrag kein Upload"}
                                    </p>
                                    <Input
                                      id={`betrag-${beleg.id}`}
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={beleg.betrag || ""}
                                      onChange={(e) =>
                                        updateBeleg(beleg.id, "betrag", Number.parseFloat(e.target.value) || 0)
                                      }
                                      placeholder="0.00"
                                      disabled={beleg.fahrtkosten === "FKE"}
                                      className={beleg.fahrtkosten === "FKE" ? "bg-gray-50" : ""}
                                    />
                                  </div>

                                  {/* Kameraupload - zweite Spalte */}
                                  <div className="space-y-2">
                                    <Label>Kameraupload</Label>
                                    <Button
                                      disabled={!beleg.betrag || beleg.betrag <= 0}
                                      type="button"
                                      variant="outline"
                                      onClick={() => handleCameraCapture(beleg.id, "fahrtkosten")}
                                      className="w-full"
                                    >
                                      <Camera className="w-4 h-4 mr-2" />
                                      Fotos aufnehmen
                                    </Button>
                                  </div>

                                  {/* Dateiupload - dritte Spalte */}
                                  <div className="space-y-2">
                                    <Label>Dateiupload</Label>
                                    <div className="flex items-center space-x-2">
                                      <Input
                                        type="file"
                                        accept="image/*,.pdf"
                                        multiple
                                        onChange={(e) =>
                                          handleFileUpload(beleg.id, e.target.files, "upload", "fahrtkosten")
                                        }
                                        className="hidden"
                                        id={`upload-${beleg.id}`}
                                      />
                                      <Button
                                        disabled={!beleg.betrag || beleg.betrag <= 0}
                                        type="button"
                                        variant="outline"
                                        onClick={() => document.getElementById(`upload-${beleg.id}`)?.click()}
                                        className="w-full"
                                      >
                                        <Upload className="w-4 h-4 mr-2" />
                                        Dateien hochladen
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* File Preview Section */}
                              {beleg.files.length > 0 && (
                                <div className="space-y-3">
                                  <Label className="text-sm font-medium">
                                    Hochgeladene Dateien ({beleg.files.length})
                                  </Label>
                                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                    {beleg.files.map((uploadedFile, index) => (
                                      <div key={uploadedFile.id} className="relative group">
                                        <div className="border rounded-lg p-2 bg-gray-50">
                                          {uploadedFile.preview ? (
                                            <div className="space-y-2">
                                              <img
                                                src={uploadedFile.preview || "/placeholder.svg"}
                                                alt={`Beleg ${beleg.id} - ${index + 1}`}
                                                className="w-full h-24 object-cover rounded"
                                              />
                                              <div className="flex items-center justify-between">
                                                <span className="text-xs text-gray-600 truncate">
                                                  {uploadedFile.type === "camera"
                                                    ? "📷"
                                                    : uploadedFile.file.type === "application/pdf"
                                                      ? "📄"
                                                      : "📁"}{" "}
                                                  {uploadedFile.file.name.substring(0, 15)}...
                                                </span>
                                                <Button
                                                  type="button"
                                                  variant="destructive"
                                                  size="sm"
                                                  onClick={() => removeFile(beleg.id, uploadedFile.id, "fahrtkosten")}
                                                  className="h-6 w-6 p-0"
                                                >
                                                  <X className="w-3 h-3" />
                                                </Button>
                                              </div>
                                            </div>
                                          ) : (
                                            <div className="space-y-2">
                                              <div className="w-full h-24 bg-gray-200 rounded flex items-center justify-center">
                                                {uploadedFile.file.type === "application/pdf" ? (
                                                  <div className="text-center">
                                                    <div className="text-2xl">📄</div>
                                                    <div className="text-xs text-gray-600">PDF</div>
                                                  </div>
                                                ) : (
                                                  <Upload className="w-6 h-6 text-gray-400" />
                                                )}
                                              </div>
                                              <div className="flex items-center justify-between">
                                                <span className="text-xs text-gray-600 truncate">
                                                  {uploadedFile.type === "camera"
                                                    ? "📷"
                                                    : uploadedFile.file.type === "application/pdf"
                                                      ? "📄"
                                                      : "📁"}{" "}
                                                  {uploadedFile.file.name.substring(0, 15)}...
                                                </span>
                                                <Button
                                                  type="button"
                                                  variant="destructive"
                                                  size="sm"
                                                  onClick={() => removeFile(beleg.id, uploadedFile.id, "fahrtkosten")}
                                                  className="h-6 w-6 p-0"
                                                >
                                                  <X className="w-3 h-3" />
                                                </Button>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>

                {/* Gesamtkosten */}
                <div className="space-y-2">
                  <Label className="text-base font-medium">Gesamtkosten Fahrtkosten</Label>
                  <Input
                    type="number"
                    value={gesamtkosten.toFixed(2)}
                    disabled
                    className="bg-gray-50 font-semibold text-lg"
                  />
                </div>
              </>
            )}
          </div>

          {/* Auslagen Section */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Auslagen (AVX)</h3>
              <Button
                variant="outline"
                onClick={() => setShowAuslagen(!showAuslagen)}
                className="flex items-center gap-2"
              >
                {showAuslagen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                {showAuslagen ? "Schließen" : "Öffnen"}
              </Button>
            </div>

            {showAuslagen && (
              <>
                <div className="space-y-4">
                  <Label className="text-base font-medium">Belege Auslagen</Label>

                  {auslagenBelege.map((beleg) => (
                    <Card key={beleg.id} className="p-4">
                      <div className="space-y-4">
                        <Label className="text-sm font-medium">Belegbilder {beleg.id - 300}</Label>

                        <div className="space-y-3">
                          <div className="space-y-2">
                            <Label htmlFor={`auslagenart-${beleg.id}`}>Auslagenart</Label>
                            <Select
                              value={beleg.auslagenart}
                              onValueChange={(value) => updateAuslagenBeleg(beleg.id, "auslagenart", value)}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Auslagenart auswählen" />
                              </SelectTrigger>
                              <SelectContent>
                                {auslagenOptions.map((option) => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {beleg.auslagenart && (
                            <div className="space-y-4">
                              <Label className="text-sm font-medium">{getAuslagenLabel(beleg.auslagenart)}</Label>

                              {/* Upload Section */}
                              <div className="space-y-4">
                                {/* Sonstige Bezeichnung - nur bei Sonstige Auslagen */}
                                {beleg.auslagenart === "AVS" && (
                                  <div className="space-y-2">
                                    <Label htmlFor={`sonstige Bezeichnung-${beleg.id}`}>Sonstige Bezeichnung</Label>
                                    <Input
                                      id={`sonstigeBezeichnung-${beleg.id}`}
                                      type="text"
                                      value={beleg.sonstigeBezeichnung || ""}
                                      onChange={(e) =>
                                        updateAuslagenBeleg(beleg.id, "sonstigeBezeichnung", e.target.value)
                                      }
                                      placeholder="Bitte angeben"
                                    />
                                  </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  {/* Betrag - erste Spalte */}
                                  <div className="space-y-2">
                                    <Label htmlFor={`betrag-${beleg.id}`}>Betrag</Label>
                                    <p className="text-xs text-gray-500">Ohne Eingabe Betrag kein Upload</p>
                                    <Input
                                      id={`betrag-${beleg.id}`}
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={beleg.betrag || ""}
                                      onChange={(e) =>
                                        updateAuslagenBeleg(beleg.id, "betrag", Number.parseFloat(e.target.value) || 0)
                                      }
                                      placeholder="0.00"
                                    />
                                  </div>

                                  {/* Kameraupload - zweite Spalte */}
                                  <div className="space-y-2">
                                    <Label>Kameraupload</Label>
                                    <Button
                                      disabled={!beleg.betrag || beleg.betrag <= 0}
                                      type="button"
                                      variant="outline"
                                      onClick={() => handleCameraCapture(beleg.id, "auslagen")}
                                      className="w-full"
                                    >
                                      <Camera className="w-4 h-4 mr-2" />
                                      Fotos aufnehmen
                                    </Button>
                                  </div>

                                  {/* Dateiupload - dritte Spalte */}
                                  <div className="space-y-2">
                                    <Label>Dateiupload</Label>
                                    <div className="flex items-center space-x-2">
                                      <Input
                                        type="file"
                                        accept="image/*,.pdf"
                                        multiple
                                        onChange={(e) =>
                                          handleFileUpload(beleg.id, e.target.files, "upload", "auslagen")
                                        }
                                        className="hidden"
                                        id={`upload-${beleg.id}`}
                                      />
                                      <Button
                                        disabled={!beleg.betrag || beleg.betrag <= 0}
                                        type="button"
                                        variant="outline"
                                        onClick={() => document.getElementById(`upload-${beleg.id}`)?.click()}
                                        className="w-full"
                                      >
                                        <Upload className="w-4 h-4 mr-2" />
                                        Dateien hochladen
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* File Preview Section */}
                              {beleg.files.length > 0 && (
                                <div className="space-y-3">
                                  <Label className="text-sm font-medium">
                                    Hochgeladene Dateien ({beleg.files.length})
                                  </Label>
                                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                    {beleg.files.map((uploadedFile, index) => (
                                      <div key={uploadedFile.id} className="relative group">
                                        <div className="border rounded-lg p-2 bg-gray-50">
                                          {uploadedFile.preview ? (
                                            <div className="space-y-2">
                                              <img
                                                src={uploadedFile.preview || "/placeholder.svg"}
                                                alt={`Beleg ${beleg.id} - ${index + 1}`}
                                                className="w-full h-24 object-cover rounded"
                                              />
                                              <div className="flex items-center justify-between">
                                                <span className="text-xs text-gray-600 truncate">
                                                  {uploadedFile.type === "camera"
                                                    ? "📷"
                                                    : uploadedFile.file.type === "application/pdf"
                                                      ? "📄"
                                                      : "📁"}{" "}
                                                  {uploadedFile.file.name.substring(0, 15)}...
                                                </span>
                                                <Button
                                                  type="button"
                                                  variant="destructive"
                                                  size="sm"
                                                  onClick={() => removeFile(beleg.id, uploadedFile.id, "auslagen")}
                                                  className="h-6 w-6 p-0"
                                                >
                                                  <X className="w-3 h-3" />
                                                </Button>
                                              </div>
                                            </div>
                                          ) : (
                                            <div className="space-y-2">
                                              <div className="w-full h-24 bg-gray-200 rounded flex items-center justify-center">
                                                {uploadedFile.file.type === "application/pdf" ? (
                                                  <div className="text-center">
                                                    <div className="text-2xl">📄</div>
                                                    <div className="text-xs text-gray-600">PDF</div>
                                                  </div>
                                                ) : (
                                                  <Upload className="w-6 h-6 text-gray-400" />
                                                )}
                                              </div>
                                              <div className="flex items-center justify-between">
                                                <span className="text-xs text-gray-600 truncate">
                                                  {uploadedFile.type === "camera"
                                                    ? "📷"
                                                    : uploadedFile.file.type === "application/pdf"
                                                      ? "📄"
                                                      : "📁"}{" "}
                                                  {uploadedFile.file.name.substring(0, 15)}...
                                                </span>
                                                <Button
                                                  type="button"
                                                  variant="destructive"
                                                  size="sm"
                                                  onClick={() => removeFile(beleg.id, uploadedFile.id, "auslagen")}
                                                  className="h-6 w-6 p-0"
                                                >
                                                  <X className="w-3 h-3" />
                                                </Button>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>

                {/* Gesamtkosten */}
                <div className="space-y-2">
                  <Label className="text-base font-medium">Gesamtkosten Auslagen</Label>
                  <Input
                    type="number"
                    value={gesamtAuslagenkosten.toFixed(2)}
                    disabled
                    className="bg-gray-50 font-semibold text-lg"
                  />
                </div>
              </>
            )}
          </div>

          {/* Unterkunft Section */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Unterkunft (UVX)</h3>
              <Button
                variant="outline"
                onClick={() => setShowUnterkunft(!showUnterkunft)}
                className="flex items-center gap-2"
              >
                {showUnterkunft ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                {showUnterkunft ? "Schließen" : "Öffnen"}
              </Button>
            </div>

            {showUnterkunft && (
              <>
                <div className="space-y-4">
                  <Label className="text-base font-medium">Belege Unterkunft</Label>

                  {unterkunftsBelege.map((beleg) => (
                    <Card key={beleg.id} className="p-4">
                      <div className="space-y-4">
                        <Label className="text-sm font-medium">Belegbilder {beleg.id - 200}</Label>

                        <div className="space-y-3">
                          <div className="space-y-2">
                            <Label htmlFor={`unterkunftsart-${beleg.id}`}>Unterkunftsart</Label>
                            <Select
                              value={beleg.unterkunftsart}
                              onValueChange={(value) => updateUnterkunftsBeleg(beleg.id, "unterkunftsart", value)}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Unterkunftsart auswählen" />
                              </SelectTrigger>
                              <SelectContent>
                                {unterkunftsOptions.map((option) => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {beleg.unterkunftsart && (
                            <div className="space-y-4">
                              <Label className="text-sm font-medium">{getUnterkunftsLabel(beleg.unterkunftsart)}</Label>

                              {/* Upload Section */}
                              <div className="space-y-4">
                                {/* Sonstige Bezeichnung - nur bei Sonstige Unterkunft */}
                                {beleg.unterkunftsart === "UVS" && (
                                  <div className="space-y-2">
                                    <Label htmlFor={`sonstigeBezeichnung-${beleg.id}`}>Sonstige Bezeichnung</Label>
                                    <Input
                                      id={`sonstigeBezeichnung-${beleg.id}`}
                                      type="text"
                                      value={beleg.sonstigeBezeichnung || ""}
                                      onChange={(e) =>
                                        updateUnterkunftsBeleg(beleg.id, "sonstigeBezeichnung", e.target.value)
                                      }
                                      placeholder="Bitte angeben"
                                    />
                                  </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  {/* Betrag - erste Spalte */}
                                  <div className="space-y-2">
                                    <Label htmlFor={`betrag-${beleg.id}`}>Betrag</Label>
                                    <p className="text-xs text-gray-500">Ohne Eingabe Betrag kein Upload</p>
                                    <Input
                                      id={`betrag-${beleg.id}`}
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={beleg.betrag || ""}
                                      onChange={(e) =>
                                        updateUnterkunftsBeleg(
                                          beleg.id,
                                          "betrag",
                                          Number.parseFloat(e.target.value) || 0,
                                        )
                                      }
                                      placeholder="0.00"
                                    />
                                  </div>

                                  {/* Kameraupload - zweite Spalte */}
                                  <div className="space-y-2">
                                    <Label>Kameraupload</Label>
                                    <Button
                                      disabled={!beleg.betrag || beleg.betrag <= 0}
                                      type="button"
                                      variant="outline"
                                      onClick={() => handleCameraCapture(beleg.id, "unterkunft")}
                                      className="w-full"
                                    >
                                      <Camera className="w-4 h-4 mr-2" />
                                      Fotos aufnehmen
                                    </Button>
                                  </div>

                                  {/* Dateiupload - dritte Spalte */}
                                  <div className="space-y-2">
                                    <Label>Dateiupload</Label>
                                    <div className="flex items-center space-x-2">
                                      <Input
                                        type="file"
                                        accept="image/*,.pdf"
                                        multiple
                                        onChange={(e) =>
                                          handleFileUpload(beleg.id, e.target.files, "upload", "unterkunft")
                                        }
                                        className="hidden"
                                        id={`upload-${beleg.id}`}
                                      />
                                      <Button
                                        disabled={!beleg.betrag || beleg.betrag <= 0}
                                        type="button"
                                        variant="outline"
                                        onClick={() => document.getElementById(`upload-${beleg.id}`)?.click()}
                                        className="w-full"
                                      >
                                        <Upload className="w-4 h-4 mr-2" />
                                        Dateien hochladen
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* File Preview Section */}
                              {beleg.files.length > 0 && (
                                <div className="space-y-3">
                                  <Label className="text-sm font-medium">
                                    Hochgeladene Dateien ({beleg.files.length})
                                  </Label>
                                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                    {beleg.files.map((uploadedFile, index) => (
                                      <div key={uploadedFile.id} className="relative group">
                                        <div className="border rounded-lg p-2 bg-gray-50">
                                          {uploadedFile.preview ? (
                                            <div className="space-y-2">
                                              <img
                                                src={uploadedFile.preview || "/placeholder.svg"}
                                                alt={`Beleg ${beleg.id} - ${index + 1}`}
                                                className="w-full h-24 object-cover rounded"
                                              />
                                              <div className="flex items-center justify-between">
                                                <span className="text-xs text-gray-600 truncate">
                                                  {uploadedFile.type === "camera"
                                                    ? "📷"
                                                    : uploadedFile.file.type === "application/pdf"
                                                      ? "📄"
                                                      : "📁"}{" "}
                                                  {uploadedFile.file.name.substring(0, 15)}...
                                                </span>
                                                <Button
                                                  type="button"
                                                  variant="destructive"
                                                  size="sm"
                                                  onClick={() => removeFile(beleg.id, uploadedFile.id, "unterkunft")}
                                                  className="h-6 w-6 p-0"
                                                >
                                                  <X className="w-3 h-3" />
                                                </Button>
                                              </div>
                                            </div>
                                          ) : (
                                            <div className="space-y-2">
                                              <div className="w-full h-24 bg-gray-200 rounded flex items-center justify-center">
                                                {uploadedFile.file.type === "application/pdf" ? (
                                                  <div className="text-center">
                                                    <div className="text-2xl">📄</div>
                                                    <div className="text-xs text-gray-600">PDF</div>
                                                  </div>
                                                ) : (
                                                  <Upload className="w-6 h-6 text-gray-400" />
                                                )}
                                              </div>
                                              <div className="flex items-center justify-between">
                                                <span className="text-xs text-gray-600 truncate">
                                                  {uploadedFile.type === "camera"
                                                    ? "📷"
                                                    : uploadedFile.file.type === "application/pdf"
                                                      ? "📄"
                                                      : "📁"}{" "}
                                                  {uploadedFile.file.name.substring(0, 15)}...
                                                </span>
                                                <Button
                                                  type="button"
                                                  variant="destructive"
                                                  size="sm"
                                                  onClick={() => removeFile(beleg.id, uploadedFile.id, "unterkunft")}
                                                  className="h-6 w-6 p-0"
                                                >
                                                  <X className="w-3 h-3" />
                                                </Button>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>

                {/* Gesamtkosten */}
                <div className="space-y-2">
                  <Label className="text-base font-medium">Gesamtkosten Unterkunft</Label>
                  <Input
                    type="number"
                    value={gesamtUnterkunftskosten.toFixed(2)}
                    disabled
                    className="bg-gray-50 font-semibold text-lg"
                  />
                </div>
              </>
            )}
          </div>

          {/* Verpflegungsmehraufwand Section */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Verpflegungsmehraufwand (KVX)</h3>
              <Button
                variant="outline"
                onClick={() => setShowVerpflegung(!showVerpflegung)}
                className="flex items-center gap-2"
              >
                {showVerpflegung ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                {showVerpflegung ? "Schließen" : "Öffnen"}
              </Button>
            </div>

            {showVerpflegung && (
              <>
                <div className="bg-blue-50 p-4 rounded-lg">
                  <p className="text-sm text-blue-800">
                    Verpflegungsmehraufwand bei Reisen. Fülle jede der drei folgenden Eingabelisten für die Länder aus,
                    in denen du Anspruch auf Verpflegungsmehraufwand hast. Beginne mit der Angabe von 'Reisebeginn' und
                    'Reiseende', nur dann kann der Verpflegungsmehraufwand berechnet werden!
                  </p>
                </div>

                {/* Reisedaten */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="reisebeginn">Reisebeginn</Label>
                    <Input
                      id="reisebeginn"
                      type="datetime-local"
                      value={reisebeginn}
                      onChange={(e) => setReisebeginn(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="reiseende">Reiseende</Label>
                    <Input
                      id="reiseende"
                      type="datetime-local"
                      value={reiseende}
                      onChange={(e) => setReiseende(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="anzahlStunden">Stunden</Label>
                    <Input
                      id="anzahlStunden"
                      type="number"
                      value={anzahlStunden}
                      disabled
                      className="bg-gray-50 font-medium"
                      placeholder="Automatisch berechnet"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="gesamtTage">Tage (berechnet)</Label>
                    <Input
                      id="gesamtTage"
                      type="number"
                      value={calculateTotalTravelDays(reisebeginn, reiseende)}
                      disabled
                      className="bg-gray-50 font-medium"
                      placeholder="Automatisch berechnet"
                    />
                  </div>
                </div>

                {dateValidationError && (
                  <div className="col-span-full">
                    <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg border border-red-200">
                      ⚠️ {dateValidationError}
                    </p>
                  </div>
                )}
                {kvxValidationError && (
                  <div className="col-span-full">
                    <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg border border-red-200">
                      ⚠️ {kvxValidationError}
                    </p>
                    <div className="mt-2 text-xs text-gray-600 bg-gray-50 p-2 rounded">
                      <p>
                        <strong>Aktuelle Werte:</strong>
                      </p>
                      <p>• Reisetage: {calculateTotalTravelDays(reisebeginn, reiseende)} Tage</p>
                      <p>• KVX-Tage gesamt: {calculateTotalKvxDays()} Tage</p>
                    </div>
                  </div>
                )}

                {/* Eingabeliste 1 - Deutschland */}
                <Card className="p-4">
                  <div className="space-y-4">
                    <h4 className="text-base font-semibold">Eingabeliste 1</h4>
                    <div className="bg-green-50 p-3 rounded">
                      <p className="text-sm text-green-800">
                        Eingabeliste Verpflegungsmehraufwand für Reisen in Deutschland. Trage die Anzahl an Tagen ein,
                        an denen du während deiner Reise, die Ausgaben für Frühstück oder Mittagessen oder Abendessen
                        NICHT erstattet bekommen hast.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="kvx-d1">Anzahl Tage nur Frühstück</Label>
                        <Input
                          id="kvx-d1"
                          type="number"
                          min="0"
                          value={kvxD1}
                          onChange={(e) => setKvxD1(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-d2">Anzahl Tage nur Mittagessen</Label>
                        <Input
                          id="kvx-d2"
                          type="number"
                          min="0"
                          value={kvxD2}
                          onChange={(e) => setKvxD2(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-d3">Anzahl Tage nur Abendessen</Label>
                        <Input
                          id="kvx-d3"
                          type="number"
                          min="0"
                          value={kvxD3}
                          onChange={(e) => setKvxD3(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-d4">Anzahl Tage Frühstück + Mittagessen</Label>
                        <Input
                          id="kvx-d4"
                          type="number"
                          min="0"
                          value={kvxD4}
                          onChange={(e) => setKvxD4(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-d5">Anzahl Tage Frühstück + Abendessen</Label>
                        <Input
                          id="kvx-d5"
                          type="number"
                          min="0"
                          value={kvxD5}
                          onChange={(e) => setKvxD5(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-d6">Anzahl Tage Mittagessen + Abendessen</Label>
                        <Input
                          id="kvx-d6"
                          type="number"
                          min="0"
                          value={kvxD6}
                          onChange={(e) => setKvxD6(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-d7">Anzahl Tage alle drei Mahlzeiten</Label>
                        <Input
                          id="kvx-d7"
                          type="number"
                          min="0"
                          value={kvxD7}
                          onChange={(e) => setKvxD7(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                    </div>

                    <Button type="button" variant="secondary" onClick={calculateKvxD}>
                      Berechne Verpflegungsmehraufwand Deutschland
                    </Button>
                    <Button type="button" variant="destructive" onClick={clearKvxD}>
                      Eingabeliste löschen
                    </Button>
                    <div className="space-y-2">
                      <Label className="text-base font-medium">Berechneter Betrag Deutschland</Label>
                      <Input
                        type="number"
                        value={kvxD.toFixed(2)}
                        disabled
                        className="bg-gray-50 font-semibold text-lg"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                </Card>

                {/* Eingabeliste 2 - Namibia */}
                <Card className="p-4">
                  <div className="space-y-4">
                    <h4 className="text-base font-semibold">Eingabeliste 2</h4>
                    <div className="bg-yellow-50 p-3 rounded">
                      <p className="text-sm text-yellow-800">
                        Eingabeliste Verpflegungsmehraufwand für Reisen in Namibia. Trage die Anzahl an Tagen ein, an
                        denen du während deiner Reise, die Ausgaben für Frühstück oder Mittagessen oder Abendessen NICHT
                        erstattet bekommen hast.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="kvx-n1">Anzahl Tage nur Frühstück</Label>
                        <Input
                          id="kvx-n1"
                          type="number"
                          min="0"
                          value={kvxN1}
                          onChange={(e) => setKvxN1(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-n2">Anzahl Tage nur Mittagessen</Label>
                        <Input
                          id="kvx-n2"
                          type="number"
                          min="0"
                          value={kvxN2}
                          onChange={(e) => setKvxN2(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-n3">Anzahl Tage nur Abendessen</Label>
                        <Input
                          id="kvx-n3"
                          type="number"
                          min="0"
                          value={kvxN3}
                          onChange={(e) => setKvxN3(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-n4">Anzahl Tage Frühstück + Mittagessen</Label>
                        <Input
                          id="kvx-n4"
                          type="number"
                          min="0"
                          value={kvxN4}
                          onChange={(e) => setKvxN4(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-n5">Anzahl Tage Frühstück + Abendessen</Label>
                        <Input
                          id="kvx-n5"
                          type="number"
                          min="0"
                          value={kvxN5}
                          onChange={(e) => setKvxN5(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-n6">Anzahl Tage Mittagessen + Abendessen</Label>
                        <Input
                          id="kvx-n6"
                          type="number"
                          min="0"
                          value={kvxN6}
                          onChange={(e) => setKvxN6(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-n7">Anzahl Tage alle drei Mahlzeiten</Label>
                        <Input
                          id="kvx-n7"
                          type="number"
                          min="0"
                          value={kvxN7}
                          onChange={(e) => setKvxN7(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                    </div>

                    <Button type="button" variant="secondary" onClick={calculateKvxN}>
                      Berechne Verpflegungsmehraufwand Namibia
                    </Button>
                    <Button type="button" variant="destructive" onClick={clearKvxN}>
                      Eingabeliste löschen
                    </Button>
                    <div className="space-y-2">
                      <Label className="text-base font-medium">Berechneter Betrag Namibia</Label>
                      <Input
                        type="number"
                        value={kvxN.toFixed(2)}
                        disabled
                        className="bg-gray-50 font-semibold text-lg"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                </Card>

                {/* Eingabeliste 3 - Simbabwe */}
                <Card className="p-4">
                  <div className="space-y-4">
                    <h4 className="text-base font-semibold">Eingabeliste 3</h4>
                    <div className="bg-orange-50 p-3 rounded">
                      <p className="text-sm text-orange-800">
                        Eingabeliste Verpflegungsmehraufwand für Reisen in Simbabwe. Trage die Anzahl an Tagen ein, an
                        denen du während deiner Reise, die Ausgaben für Frühstück oder Mittagessen oder Abendessen NICHT
                        erstattet bekommen hast.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="kvx-s1">Anzahl Tage nur Frühstück</Label>
                        <Input
                          id="kvx-s1"
                          type="number"
                          min="0"
                          value={kvxS1}
                          onChange={(e) => setKvxS1(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-s2">Anzahl Tage nur Mittagessen</Label>
                        <Input
                          id="kvx-s2"
                          type="number"
                          min="0"
                          value={kvxS2}
                          onChange={(e) => setKvxS2(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-s3">Anzahl Tage nur Abendessen</Label>
                        <Input
                          id="kvx-s3"
                          type="number"
                          min="0"
                          value={kvxS3}
                          onChange={(e) => setKvxS3(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-s4">Anzahl Tage Frühstück + Mittagessen</Label>
                        <Input
                          id="kvx-s4"
                          type="number"
                          min="0"
                          value={kvxS4}
                          onChange={(e) => setKvxS4(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-s5">Anzahl Tage Frühstück + Abendessen</Label>
                        <Input
                          id="kvx-s5"
                          type="number"
                          min="0"
                          value={kvxS5}
                          onChange={(e) => setKvxS5(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-s6">Anzahl Tage Mittagessen + Abendessen</Label>
                        <Input
                          id="kvx-s6"
                          type="number"
                          min="0"
                          value={kvxS6}
                          onChange={(e) => setKvxS6(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="kvx-s7">Anzahl Tage alle drei Mahlzeiten</Label>
                        <Input
                          id="kvx-s7"
                          type="number"
                          min="0"
                          value={kvxS7}
                          onChange={(e) => setKvxS7(Number(e.target.value) || 0)}
                          placeholder="0"
                        />
                      </div>
                    </div>

                    <Button type="button" variant="secondary" onClick={calculateKvxS}>
                      Berechne Verpflegungsmehraufwand Simbabwe
                    </Button>
                    <Button type="button" variant="destructive" onClick={clearKvxS}>
                      Eingabeliste löschen
                    </Button>
                    <div className="space-y-2">
                      <Label className="text-base font-medium">Berechneter Betrag Simbabwe</Label>
                      <Input
                        type="number"
                        value={kvxS.toFixed(2)}
                        disabled
                        className="bg-gray-50 font-semibold text-lg"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                </Card>
              </>
            )}
          </div>

          {/* PDF Generation Section */}
          <div className="space-y-6">
            <h3 className="text-lg font-semibold">PDF-Erstellung</h3>
            {/* Signature Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label className="text-base font-medium">Unterschrift</Label>
                <Button
                  variant="outline"
                  onClick={() => setIsSignaturePadOpen(true)}
                  className="flex items-center gap-2"
                >
                  ✍️ Unterschreiben
                </Button>
              </div>

              {signature && (
                <div className="space-y-2">
                  <div className="border rounded-lg p-4 bg-gray-50">
                    <img src={signature || "/placeholder.svg"} alt="Unterschrift" className="max-h-20 mx-auto" />
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setSignature("")} className="w-full">
                    Unterschrift löschen
                  </Button>
                </div>
              )}
            </div>
            <div className="space-y-4">
              {pdfStatus === "idle" && (
                <Button disabled={!isFormValid} onClick={createPDF} className="w-full md:w-auto">
                  PDF erstellen
                </Button>
              )}

              {pdfStatus === "creating" && (
                <Button disabled className="w-full md:w-auto">
                  PDF wird erstellt...
                </Button>
              )}

              {pdfStatus === "ready" && (
                <div className="space-y-2">
                  <p className="text-sm text-green-600 bg-green-50 p-3 rounded-lg border border-green-200">
                    ✅ PDF erfolgreich erstellt!
                  </p>
                  <div className="flex space-x-4">
                    <Button onClick={downloadPDF} className="w-full md:w-auto">
                      PDF herunterladen
                    </Button>
                    <Button variant="secondary" onClick={openPDFInNewTab} className="w-full md:w-auto">
                      PDF in neuem Tab öffnen
                    </Button>
                  </div>
                </div>
              )}

              {pdfStatus === "error" && (
                <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg border border-red-200">❌ {pdfError}</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
      {/* Signature Pad Modal */}
      {isSignaturePadOpen && <SignaturePad />}
    </div>
  )
}
