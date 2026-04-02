import { useRef, useState } from 'react'
import { Upload, FileText, AlertCircle, CheckCircle, ArrowLeft } from 'lucide-react'
import { parseFidelityCSV } from '../utils/csvParser'
import type { PortfolioSummary } from '../types'

interface Props {
  onLoad: (data: PortfolioSummary) => void
  showBack?: boolean
  onBack?: () => void
}

export default function UploadCSV({ onLoad, showBack, onBack }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  function handleFile(file: File) {
    if (!file) return
    setError(null)
    setSuccess(false)

    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string
        const data = parseFidelityCSV(text)
        onLoad(data)
        setSuccess(true)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to parse CSV file.')
      }
    }
    reader.readAsText(file)
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-8 fade-in">
      {showBack && onBack && (
        <div className="w-full max-w-lg">
          <button onClick={onBack} className="flex items-center gap-2 text-text-muted text-sm hover:text-text-secondary transition-colors">
            <ArrowLeft size={14} /> Back to portfolio
          </button>
        </div>
      )}
      {/* Hero */}
      <div className="text-center">
        <h1 className="text-3xl font-bold text-text-primary mb-3">
          {showBack ? 'Update Portfolio Data' : 'Fidelity Portfolio Dashboard'}
        </h1>
        <p className="text-text-secondary max-w-md">
          Upload your Fidelity portfolio CSV export to get a real-time analysis with
          fundamental research for every holding.
        </p>
      </div>

      {/* Upload Zone */}
      <div
        className={`upload-zone w-full max-w-lg rounded-2xl p-10 text-center cursor-pointer ${isDragging ? 'drag-over' : ''}`}
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={onFileChange}
        />

        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 bg-accent-blue/10 rounded-2xl flex items-center justify-center">
            <Upload size={28} className="text-accent-blue" />
          </div>
          <div>
            <p className="text-text-primary font-medium mb-1">
              {isDragging ? 'Drop your CSV here' : 'Drop CSV or click to browse'}
            </p>
            <p className="text-text-muted text-sm">Fidelity portfolio export (.csv)</p>
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-3 bg-accent-red/10 border border-accent-red/20 rounded-xl p-4 max-w-lg w-full">
          <AlertCircle size={18} className="text-accent-red mt-0.5 shrink-0" />
          <div>
            <p className="text-accent-red font-medium text-sm">Parse Error</p>
            <p className="text-text-secondary text-sm mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Success */}
      {success && (
        <div className="flex items-center gap-3 bg-accent-green/10 border border-accent-green/20 rounded-xl p-4 max-w-lg w-full">
          <CheckCircle size={18} className="text-accent-green" />
          <p className="text-accent-green font-medium text-sm">Portfolio loaded successfully!</p>
        </div>
      )}

      {/* Instructions */}
      <div className="max-w-lg w-full">
        <p className="text-text-muted text-xs font-medium uppercase tracking-wider mb-3">
          How to export from Fidelity
        </p>
        <ol className="space-y-2">
          {[
            'Log in to Fidelity and go to Accounts & Trade → Portfolio',
            'Click the "Download" button near the top of your positions',
            'Select "Positions" and download as CSV',
            'Upload the file above',
          ].map((step, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-bg-card border border-bg-border text-text-muted text-xs flex items-center justify-center shrink-0 mt-0.5">
                {i + 1}
              </span>
              <span className="text-text-secondary text-sm">{step}</span>
            </li>
          ))}
        </ol>

        {/* Sample CSV hint */}
        <button
          className="mt-5 text-accent-blue text-sm flex items-center gap-2 hover:text-accent-blue/80 transition-colors"
          onClick={() => {
            const sampleCSV = `"Brokerage"\n\n"Account Name","My Portfolio","Institution"\n"Individual","Z12345678","Fidelity Investments"\n\n"Symbol","Description","Quantity","Last Price","Last Price Change","Current Value","Today's Gain/Loss Dollar","Today's Gain/Loss Percent","Total Gain/Loss Dollar","Total Gain/Loss Percent","Percent Of Account","Cost Basis Total","Average Cost Basis","Type"\n"AAPL","APPLE INC","50","$189.25","+$1.45","$9,462.50","+$72.50","+0.77%","+$2,962.50","+45.59%","18.45%","$6,500.00","$130.00","Cash"\n"MSFT","MICROSOFT CORP","25","$415.50","-$2.30","$10,387.50","-$57.50","-0.55%","+$4,887.50","+88.86%","20.25%","$5,500.00","$220.00","Cash"\n"GOOGL","ALPHABET INC CL A","30","$175.80","+$0.90","$5,274.00","+$27.00","+0.51%","+$774.00","+17.21%","10.28%","$4,500.00","$150.00","Cash"\n"NVDA","NVIDIA CORP","20","$875.30","+$15.20","$17,506.00","+$304.00","+1.77%","+$9,506.00","+118.83%","34.13%","$8,000.00","$400.00","Cash"\n"JPM","JPMORGAN CHASE & CO","40","$215.40","-$1.10","$8,616.00","-$44.00","-0.51%","+$1,616.00","+23.09%","16.80%","$7,000.00","$175.00","Cash"\n\n"Pending Activity"\n"Total Account Value",,,,,,"$51,246.00",,,,,,`

            const blob = new Blob([sampleCSV], { type: 'text/csv' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = 'sample_portfolio.csv'
            a.click()
            URL.revokeObjectURL(url)
          }}
        >
          <FileText size={14} />
          Download sample CSV
        </button>
      </div>
    </div>
  )
}
