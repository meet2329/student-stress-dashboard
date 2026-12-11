import React, { useState, useMemo } from 'react'
import { motion } from 'framer-motion'
import { useAIEda, STAGES } from '../../context/AIEdaContext'
import { useNavigate } from 'react-router-dom'
import { Database, ArrowRight, BarChart3, Filter, ChevronLeft, ChevronRight, Layers } from 'lucide-react'
import GenericBarChart from '../../components/charts/GenericBarChart'
import UnivariateDonut from '../../components/charts/UnivariateDonut'
import BoxPlotChart from '../../components/charts/BoxPlotChart'
import { computeHistogramData, computeCategoryData } from '../../utils/chartRecommendationEngine'

export default function DynamicUnivariatePage() {
  const { pipelineStage, aiPlan, datasetProfile, analysisData, fileName } = useAIEda()
  const navigate = useNavigate()

  const [filterType, setFilterType] = useState('all') // 'all' | 'numerical' | 'categorical'
  const [activeSlideIndex, setActiveSlideIndex] = useState(0) // 0 = all, or 1-based index
  const [viewMode, setViewMode] = useState('all') // 'all' (scroll all slides) | 'presentation' (one slide at a time)

  const rows = useMemo(() => analysisData?.rows || [], [analysisData])

  // Extract and format all univariate findings with empirical metrics
  const findings = useMemo(() => {
    if (!datasetProfile || !datasetProfile.columnProfiles) return []

    const validProfiles = datasetProfile.columnProfiles.filter(col => 
      !col.isIdLike && !col.isConstant && col.inferredType !== 'empty' && col.inferredType !== 'date'
    )

    return validProfiles.map((col, idx) => {
      const isNum = col.inferredType === 'numerical'
      const colName = col.name
      const cleanName = colName.replace(/_/g, ' ')

      if (isNum) {
        // Numerical Finding
        const minVal = col.min ?? 0
        const maxVal = col.max ?? 0
        const meanVal = col.mean ?? 0
        const medianVal = col.median ?? 0
        const stdVal = col.std ?? 0
        const q1Val = col.q1 ?? (meanVal - stdVal * 0.67)
        const q3Val = col.q3 ?? (meanVal + stdVal * 0.67)
        const iqrVal = col.iqr ?? (q3Val - q1Val)

        const isSkewed = Math.abs(meanVal - medianVal) > (stdVal * 0.2)
        const skewType = meanVal > medianVal ? 'positively skewed (right-tailed)' : 'negatively skewed (left-tailed)'
        const histData = computeHistogramData(rows, colName, 6)

        return {
          id: idx + 1,
          type: 'numerical',
          column: colName,
          cleanName,
          question: `What is the empirical distribution shape, central tendency, and dispersion of ${cleanName}?`,
          method: 'Continuous numerical variable → histogram / binning + summary statistics (mean, median, IQR)',
          figCaption: `Fig ${idx + 1}: Histogram frequency distribution of ${cleanName}`,
          findingText: `Mean value is ${meanVal.toFixed(2)}, with median observed at ${medianVal.toFixed(2)} (Standard Deviation: ${stdVal.toFixed(2)}). The interquartile range (IQR) spans from ${q1Val.toFixed(1)} to ${q3Val.toFixed(1)}, enclosing the middle 50% of all observations. Full empirical range is [${minVal.toFixed(1)}, ${maxVal.toFixed(1)}].`,
          insightText: `The distribution is ${isSkewed ? skewType : 'approximately symmetric and well-balanced'} around the central median of ${medianVal.toFixed(1)}. Observations clustering near the median reflect standard baseline conditions, while tail values beyond ${q3Val.toFixed(1)} represent significant variance suitable for multivariate cross-correlation.`,
          renderChart: () => (
            <GenericBarChart data={histData} xKey="range" yKey="count" colName={colName} height={280} />
          )
        }
      } else {
        // Categorical Finding
        const topCats = col.topCategories || []
        const topCat = topCats[0] || { value: 'N/A', count: 0, pct: 0 }
        const secondCat = topCats[1] || null
        const uniqueCount = col.uniqueCount || topCats.length || 0
        const totalCount = rows.length || 1

        const catData = computeCategoryData(rows, colName)
        const isDonut = uniqueCount >= 2 && uniqueCount <= 5

        const findingSentence1 = `"${topCat.value}" dominates the category frequency, accounting for ${topCat.pct}% of all records (N = ${topCat.count.toLocaleString()} out of ${totalCount.toLocaleString()}).`
        const findingSentence2 = secondCat
          ? `The second highest class is "${secondCat.value}" at ${secondCat.pct}% (${secondCat.count.toLocaleString()} records), with ${uniqueCount} distinct levels detected.`
          : `A total of ${uniqueCount} distinct categorical levels were observed.`

        return {
          id: idx + 1,
          type: 'categorical',
          column: colName,
          cleanName,
          question: `What is the frequency breakdown of ${cleanName} and which category dominates?`,
          method: isDonut 
            ? 'Categorical variable → proportional distribution + donut chart'
            : 'Categorical variable → value_counts() + bar chart',
          figCaption: `Fig ${idx + 1}: ${isDonut ? 'Proportional donut' : 'Bar chart'} of ${cleanName} counts`,
          findingText: `${findingSentence1} ${findingSentence2}`,
          insightText: `Why this category dominates — the high concentration in "${topCat.value}" (${topCat.pct}%) reveals substantial behavioral or structural clustering. Downstream analyses should evaluate whether this group exhibits distinct variance profiles compared to minority categories.`,
          renderChart: () => {
            if (isDonut) {
              return <UnivariateDonut data={catData} colName={colName} />
            }
            return (
              <GenericBarChart
                data={catData}
                xKey="category"
                yKey="count"
                colName={colName}
                height={280}
              />
            )
          }
        }
      }
    })
  }, [datasetProfile, rows])

  // Filtered findings based on user toggle
  const filteredFindings = useMemo(() => {
    if (filterType === 'all') return findings
    return findings.filter(f => f.type === filterType)
  }, [findings, filterType])

  const numCount = findings.filter(f => f.type === 'numerical').length
  const catCount = findings.filter(f => f.type === 'categorical').length

  // Guards for empty or loading states
  if (pipelineStage === STAGES.EMPTY) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-xs">
          <Database className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-800">No Dataset Active</h3>
          <p className="text-xs text-slate-500 font-medium max-w-sm">
            Upload a CSV dataset on the overview page to explore univariate distributions in presentation format.
          </p>
        </div>
        <button
          onClick={() => navigate('/ai-eda')}
          className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-500 transition-all shadow-sm cursor-pointer"
        >
          <span>Go to Overview & Upload</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    )
  }

  if (pipelineStage !== STAGES.READY) {
    return (
      <div className="py-24 text-center space-y-2">
        <p className="text-sm text-slate-600 font-semibold">Generating univariate analysis findings...</p>
        <p className="text-xs text-slate-400">Computing empirical value counts, histograms, and statistical insights.</p>
      </div>
    )
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8 pb-16">
      {/* ─── Top Presentation Navigation Bar ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Univariate Analysis Slide Deck
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            M.Sc. IT (DSAI) Project Viva Presentation Format • {findings.length} Empirical Findings
          </p>
        </div>

        {/* Filter Pills & View Mode */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-xl font-semibold border border-slate-200">
            <button
              onClick={() => setFilterType('all')}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                filterType === 'all' ? 'bg-white text-blue-700 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({findings.length})
            </button>
            <button
              onClick={() => setFilterType('numerical')}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                filterType === 'numerical' ? 'bg-white text-blue-700 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Numerical ({numCount})
            </button>
            <button
              onClick={() => setFilterType('categorical')}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                filterType === 'categorical' ? 'bg-white text-blue-700 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Categorical ({catCount})
            </button>
          </div>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-xl font-semibold border border-slate-200">
            <button
              onClick={() => setViewMode('all')}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                viewMode === 'all' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Continuous
            </button>
            <button
              onClick={() => setViewMode('presentation')}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                viewMode === 'presentation' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Slide Mode
            </button>
          </div>
        </div>
      </div>

      {/* ─── Presentation Slide Controller (if Slide Mode is active) ───────── */}
      {viewMode === 'presentation' && (
        <div className="flex items-center justify-between px-2 text-xs font-bold text-slate-600">
          <button
            onClick={() => setActiveSlideIndex(prev => Math.max(0, prev - 1))}
            disabled={activeSlideIndex === 0}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 disabled:opacity-40 hover:bg-slate-50 cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" /> Previous Slide
          </button>

          <span className="font-mono text-slate-700">
            Slide {activeSlideIndex + 1} of {filteredFindings.length}
          </span>

          <button
            onClick={() => setActiveSlideIndex(prev => Math.min(filteredFindings.length - 1, prev + 1))}
            disabled={activeSlideIndex === filteredFindings.length - 1}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 disabled:opacity-40 hover:bg-slate-50 cursor-pointer transition-colors"
          >
            Next Slide <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ─── Findings Rendered in Exact Reference Image Format ─────────────── */}
      {filteredFindings.length === 0 ? (
        <div className="p-12 rounded-3xl bg-white border border-slate-200 text-center space-y-2">
          <p className="text-sm font-bold text-slate-700">No matching univariate findings found.</p>
          <p className="text-xs text-slate-400">Try selecting 'All' to view all single-variable findings.</p>
        </div>
      ) : (
        <div className="space-y-12">
          {(viewMode === 'presentation' ? [filteredFindings[activeSlideIndex]] : filteredFindings).map((item, idx) => {
            if (!item) return null
            const displayIndex = viewMode === 'presentation' ? activeSlideIndex + 1 : idx + 1

            return (
              <motion.div
                key={item.column}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="p-6 sm:p-10 rounded-3xl bg-white border border-slate-200/90 shadow-md space-y-5"
              >
                {/* 1. Header Pill: UNIVARIATE ANALYSIS */}
                <div>
                  <span className="inline-block px-4 py-1.5 rounded-xl bg-blue-50 text-blue-800 text-xs font-extrabold uppercase tracking-wider border border-blue-100/80">
                    UNIVARIATE ANALYSIS
                  </span>
                </div>

                {/* 2. Main Title: Finding N */}
                <h2 className="text-3xl sm:text-4xl font-black text-slate-950 font-serif tracking-tight">
                  Finding {displayIndex}
                </h2>

                {/* 3. Callout Box: Question N */}
                <div className="p-4 sm:p-4.5 rounded-2xl bg-blue-50/70 border border-blue-100/90">
                  <p className="text-sm sm:text-base leading-relaxed text-slate-800">
                    <span className="font-extrabold text-amber-700 mr-2">
                      Question {displayIndex}:
                    </span>
                    <span className="font-medium text-slate-900">
                      {item.question}
                    </span>
                  </p>
                </div>

                {/* 4. Method Line */}
                <div className="text-xs sm:text-sm text-slate-600 font-sans pt-0.5">
                  <span className="font-black text-blue-950 mr-1.5">
                    Method:
                  </span>
                  <span className="font-mono text-slate-700">
                    {item.method}
                  </span>
                </div>

                {/* 5. Main 2-Column Presentation Area */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2 items-stretch">
                  {/* Left Column (Chart + Figure Caption) */}
                  <div className="lg:col-span-7 flex flex-col justify-between space-y-3">
                    <div className="p-4 sm:p-5 rounded-2xl border border-blue-100/90 bg-white flex flex-col justify-between min-h-[350px] shadow-2xs">
                      {/* Top Column Header inside chart frame */}
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                          <span className="font-bold text-slate-900 text-sm">{item.cleanName}</span>
                          <span className="font-mono text-slate-500 text-xs bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            {item.column}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100">
                          {item.type === 'numerical' ? 'Continuous Numerical' : 'Discrete Categorical'}
                        </span>
                      </div>

                      {/* Chart Render Area */}
                      <div className="w-full py-2 flex-1 flex items-center justify-center">
                        {item.renderChart()}
                      </div>

                      {/* Under-Chart Column Name & X-Axis Indicator */}
                      <div className="pt-2.5 mt-1 border-t border-slate-100 flex items-center justify-between text-xs font-medium">
                        <div className="flex items-center gap-1.5 font-mono">
                          <span className="font-extrabold text-blue-900 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200 text-xs flex items-center gap-1">
                            Column: <strong className="text-slate-900 font-black">{item.column}</strong>
                          </span>
                        </div>

                        <span className="text-xs font-semibold text-slate-600 font-sans">
                          X-Axis: <strong className="text-slate-900 font-mono">{item.cleanName}</strong>
                        </span>
                      </div>
                    </div>

                    {/* Figure Caption below chart */}
                    <p className="text-xs text-slate-600 italic text-center font-serif">
                      Fig {displayIndex}: {item.type === 'numerical' ? 'Histogram distribution' : 'Bar chart'} of column "{item.column}"
                    </p>
                  </div>

                  {/* Right Column (FINDING & INSIGHT Cards) */}
                  <div className="lg:col-span-5 flex flex-col justify-between gap-4">
                    {/* Top Card: FINDING */}
                    <div className="p-5 sm:p-6 rounded-2xl bg-blue-50/40 border border-blue-100/90 shadow-2xs space-y-2 flex-1">
                      <h4 className="text-xs font-black tracking-wider text-blue-800 uppercase font-sans">
                        FINDING
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-800 leading-relaxed font-sans">
                        {item.findingText}
                      </p>
                    </div>

                    {/* Bottom Card: INSIGHT */}
                    <div className="p-5 sm:p-6 rounded-2xl bg-emerald-50/40 border border-emerald-100/90 shadow-2xs space-y-2 flex-1">
                      <h4 className="text-xs font-black tracking-wider text-emerald-800 uppercase font-sans">
                        INSIGHT
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-800 leading-relaxed font-sans">
                        {item.insightText}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 6. Footer Line / Academic Running Footer */}
                <div className="pt-6 mt-6 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500 font-serif">
                  <span>
                    M.Sc. IT (DSAI) — Semester 1 | Data Analytics Project Viva
                  </span>
                  <span className="font-mono font-bold text-slate-700">
                    {displayIndex}
                  </span>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}
    </motion.div>
  )
}
