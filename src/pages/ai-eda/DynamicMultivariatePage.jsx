import React, { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAIEda, STAGES } from '../../context/AIEdaContext'
import SectionHeader from '../../components/common/SectionHeader'
import ChartCard from '../../components/common/ChartCard'
import CorrelationHeatmap from '../../components/charts/CorrelationHeatmap'
import MiniCorrelationHeatmap from '../../components/charts/MiniCorrelationHeatmap'
import MultivariateScatterPlot from '../../components/charts/MultivariateScatterPlot'
import { useNavigate } from 'react-router-dom'
import { 
  Database, 
  ArrowRight, 
  TrendingUp, 
  TrendingDown, 
  Sparkles, 
  Grid, 
  Layers, 
  Sliders, 
  CheckCircle2, 
  AlertCircle,
  Lightbulb,
  Activity,
  Bookmark
} from 'lucide-react'
import { pearsonCorrelation, mean } from '../../utils/csvAnalyticsEngine'

export default function DynamicMultivariatePage() {
  const { pipelineStage, analysisData, datasetProfile, fileName } = useAIEda()
  const navigate = useNavigate()

  // 1. Identify Target Column and Ranked Factor Correlations against Target
  const topCorrelations = useMemo(() => {
    if (!analysisData || !analysisData.rows || !datasetProfile) return null
    const rows = analysisData.rows
    const numCols = datasetProfile.numericalColumns || []
    if (numCols.length < 2) return null

    const targetCol = datasetProfile.potentialTargets?.[0]?.column ||
      numCols.find(c => /stress|score|target|anxiety|gpa/i.test(c)) ||
      numCols[numCols.length - 1]

    const pairs = []
    numCols.forEach(col => {
      if (col === targetCol) return
      const xVals = rows.map(r => Number(r[col])).filter(n => !isNaN(n))
      const yVals = rows.map(r => Number(r[targetCol])).filter(n => !isNaN(n))
      const r = pearsonCorrelation(xVals, yVals)
      if (!isNaN(r)) {
        pairs.push({
          name: col.replace(/_/g, ' '),
          rawName: col,
          r: parseFloat(r.toFixed(3)),
          r2: parseFloat((r * r).toFixed(3)),
          isPositive: r > 0
        })
      }
    })

    const topDrivers = pairs.filter(p => p.r > 0).sort((a, b) => b.r - a.r).slice(0, 4)
    const topBuffers = pairs.filter(p => p.r < 0).sort((a, b) => a.r - b.r).slice(0, 4)

    return {
      targetCol,
      targetName: targetCol.replace(/_/g, ' '),
      topDrivers,
      topBuffers,
      allPairs: pairs
    }
  }, [analysisData, datasetProfile])

  // 2. Full Global Correlation Matrix (All Numerical Columns up to 14)
  const dynamicCorrelationData = useMemo(() => {
    if (!analysisData || !analysisData.rows || !datasetProfile) return null
    const numCols = (datasetProfile.numericalColumns || []).slice(0, 14)
    if (numCols.length < 2) return null

    const rows = analysisData.rows
    const matrix = []

    // Pre-extract numerical values
    const columnVals = {}
    numCols.forEach(col => {
      columnVals[col] = rows.map(r => Number(r[col])).filter(n => !isNaN(n))
    })

    for (let i = 0; i < numCols.length; i++) {
      const row = []
      const xVals = columnVals[numCols[i]]
      for (let j = 0; j < numCols.length; j++) {
        if (i === j) {
          row.push(1.0)
        } else {
          const yVals = columnVals[numCols[j]]
          row.push(pearsonCorrelation(xVals, yVals))
        }
      }
      matrix.push(row)
    }

    const fullVariableNames = numCols.map(c => c.replace(/_/g, ' '))

    return {
      variables: fullVariableNames,
      rawColumns: numCols,
      shortLabels: fullVariableNames,
      matrix
    }
  }, [analysisData, datasetProfile])

  // 3. Curated Thematic 3-to-4 Column Combinations
  const curatedCombinations = useMemo(() => {
    if (!analysisData || !analysisData.rows || !datasetProfile) return []
    const numCols = datasetProfile.numericalColumns || []
    if (numCols.length < 3) return []

    const target = topCorrelations?.targetCol || numCols[0]
    const list = []

    // A. Combination 1: Primary Target & Top Drivers Cluster (3 or 4 columns)
    if (topCorrelations && topCorrelations.topDrivers.length >= 2) {
      const driverCols = topCorrelations.topDrivers.slice(0, 3).map(d => d.rawName)
      const cols = [target, ...driverCols]
      list.push({
        id: 'drivers',
        title: 'Target & Compounding Risk Multipliers',
        subtitle: `Interaction matrix showing how top risk drivers compound with ${target.replace(/_/g, ' ')}`,
        badge: `${cols.length}-Column Sub-Matrix`,
        columns: cols,
        findingText: `Strongest compounding driver is ${topCorrelations.topDrivers[0].name} (r = +${topCorrelations.topDrivers[0].r}), demonstrating direct linear amplification with ${target.replace(/_/g, ' ')}.`,
        insightText: `When multiple positive drivers elevate concurrently, overall stress scores accelerate non-linearly. Targeted reduction in ${topCorrelations.topDrivers[0].name} yields the greatest systemic relief.`
      })
    }

    // B. Combination 2: Target & Protective Resilience Buffers (3 or 4 columns)
    if (topCorrelations && topCorrelations.topBuffers.length >= 2) {
      const bufferCols = topCorrelations.topBuffers.slice(0, 3).map(b => b.rawName)
      const cols = [target, ...bufferCols]
      list.push({
        id: 'buffers',
        title: 'Target & Protective Resilience Buffers',
        subtitle: `Cushioning interaction between ${target.replace(/_/g, ' ')} and protective lifestyle/support factors`,
        badge: `${cols.length}-Column Sub-Matrix`,
        columns: cols,
        findingText: `Most potent protective buffer is ${topCorrelations.topBuffers[0].name} (r = ${topCorrelations.topBuffers[0].r}), exerting significant negative correlation against high stress.`,
        insightText: `Protective factors demonstrate mutual synergy: higher resilience in one buffer category tends to strengthen overall behavioral stability, cushioning against academic friction.`
      })
    }

    // C. Combination 3: Academic Rigor & Cognitive Demands (3 or 4 columns)
    const academicCandidates = numCols.filter(c => /study|gpa|exam|grade|academic|attendance|load|score/i.test(c))
    if (academicCandidates.length >= 3) {
      const cols = academicCandidates.slice(0, 4)
      list.push({
        id: 'academic',
        title: 'Academic Performance & Workload Triad',
        subtitle: 'Pairwise interaction between study hours, academic strain, and performance metrics',
        badge: `${cols.length}-Column Sub-Matrix`,
        columns: cols,
        findingText: `Evaluates the correlation trade-off between academic exertion and performance outcomes across ${cols.length} workload dimensions.`,
        insightText: `Sustained high study hours without recovery buffers diminishes GPA returns and elevates cognitive burnout risk.`
      })
    }

    // D. Combination 4: Lifestyle Habits & Daily Recovery (3 or 4 columns)
    const lifestyleCandidates = numCols.filter(c => /sleep|screen|exercise|physical|diet|activity|rest|time|hours/i.test(c))
    if (lifestyleCandidates.length >= 3) {
      const cols = lifestyleCandidates.slice(0, 4)
      // Avoid duplicate set if it matches academic
      if (JSON.stringify(cols) !== JSON.stringify(academicCandidates.slice(0, 4))) {
        list.push({
          id: 'lifestyle',
          title: 'Daily Lifestyle & Recovery Balance',
          subtitle: 'Evaluating interdependencies between sleep duration, screen exposure, and activity',
          badge: `${cols.length}-Column Sub-Matrix`,
          columns: cols,
          findingText: `Screen exposure and sleep duration exhibit inverse tension, directly regulating student neurological recovery.`,
          insightText: `Curfew on late-night digital devices acts as an essential catalyst for restoring restorative sleep architecture.`
        })
      }
    }

    // Fallback: If less than 2 combinations generated, create general combinations
    if (list.length < 2 && numCols.length >= 3) {
      const chunk1 = numCols.slice(0, 3)
      list.push({
        id: 'chunk1',
        title: 'Primary Feature Triad',
        subtitle: 'Pairwise correlation across leading dataset numerical indicators',
        badge: '3-Column Sub-Matrix',
        columns: chunk1,
        findingText: `Correlations among ${chunk1.map(c => c.replace(/_/g, ' ')).join(', ')}.`,
        insightText: `Sub-matrix highlights local collinearity and variance sharing.`
      })
    }

    return list
  }, [analysisData, datasetProfile, topCorrelations])

  // 4. State for Interactive Custom 3-to-4 Column Mini Heatmap Explorer
  const allNumericalCols = datasetProfile?.numericalColumns || []
  
  const [selectedCustomCols, setSelectedCustomCols] = useState(() => {
    if (allNumericalCols.length >= 3) {
      return allNumericalCols.slice(0, 3)
    }
    return allNumericalCols
  })

  // Quick preset loader
  const applyPreset = (presetType) => {
    if (!allNumericalCols || allNumericalCols.length < 3) return
    const target = topCorrelations?.targetCol || allNumericalCols[0]

    if (presetType === 'drivers' && topCorrelations?.topDrivers?.length >= 2) {
      setSelectedCustomCols([target, ...topCorrelations.topDrivers.slice(0, 2).map(d => d.rawName)])
    } else if (presetType === 'buffers' && topCorrelations?.topBuffers?.length >= 2) {
      setSelectedCustomCols([target, ...topCorrelations.topBuffers.slice(0, 2).map(b => b.rawName)])
    } else if (presetType === 'academic') {
      const matched = allNumericalCols.filter(c => /study|gpa|exam|grade|academic|attendance/i.test(c))
      if (matched.length >= 3) setSelectedCustomCols(matched.slice(0, 3))
      else setSelectedCustomCols(allNumericalCols.slice(0, 3))
    } else if (presetType === 'lifestyle') {
      const matched = allNumericalCols.filter(c => /sleep|screen|exercise|physical|diet|activity/i.test(c))
      if (matched.length >= 3) setSelectedCustomCols(matched.slice(0, 3))
      else setSelectedCustomCols(allNumericalCols.slice(allNumericalCols.length - 3))
    }
  }

  // Toggle selection with a strict 3-to-4 constraint
  const toggleColumnSelection = (col) => {
    if (selectedCustomCols.includes(col)) {
      if (selectedCustomCols.length > 2) {
        setSelectedCustomCols(selectedCustomCols.filter(c => c !== col))
      }
    } else {
      if (selectedCustomCols.length < 4) {
        setSelectedCustomCols([...selectedCustomCols, col])
      } else {
        // Replace the oldest item if already 4 selected
        setSelectedCustomCols([...selectedCustomCols.slice(1), col])
      }
    }
  }

  // Empty State Guard
  if (pipelineStage === STAGES.EMPTY) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-xs">
          <Database className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-800">No Dataset Active</h3>
          <p className="text-xs text-slate-500 font-medium max-w-sm">
            Upload a CSV dataset on the overview page to explore multivariate correlation surfaces and interaction matrices.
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
        <p className="text-sm text-slate-600 font-semibold">Processing correlation matrices...</p>
        <p className="text-xs text-slate-400">Evaluating full global correlation matrix and multi-column sub-heatmaps.</p>
      </div>
    )
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-10 pb-16">
      {/* ─── VIVA SLIDE HEADER ──────────────────────────────────────────────── */}
      <div className="space-y-4 border-b border-slate-200/90 pb-6">
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-xl bg-blue-50 text-blue-800 text-xs font-black uppercase tracking-wider border border-blue-200/80">
            MULTIVARIATE EDA SUITE
          </span>
          <span className="text-xs font-mono font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
            N = {analysisData?.rows?.length?.toLocaleString() || '3,000'} Rows × {datasetProfile?.numericalColumns?.length || 0} Features
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black text-slate-950 font-serif tracking-tight">
          Multivariate Correlation Heatmap & Scatter Plot
        </h1>

        <p className="text-xs sm:text-sm text-slate-600 font-sans max-w-3xl leading-relaxed">
          Comprehensive multi-factor analytics synthesized from{' '}
          <strong className="text-slate-900 font-semibold">{fileName || 'uploaded dataset'}</strong>.
          Features the complete <strong>Global Correlation Matrix Heatmap</strong>, focused{' '}
          <strong>3-to-4 column mini heatmaps</strong>, custom sub-matrix builder, and an interactive{' '}
          <strong>Multivariate Scatter Plot</strong> with color cohort projection.
        </p>

        {/* 2 Primary Navigation Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px] mr-1">Jump to:</span>
          <a
            href="#technique-heatmap"
            className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold border border-blue-200/80 transition-colors flex items-center gap-1.5"
          >
            <span className="w-2 h-2 rounded-full bg-blue-600" />
            <span>1. Correlation Heatmap & Sub-Matrices</span>
          </a>
          <a
            href="#technique-scatter"
            className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold border border-indigo-200/80 transition-colors flex items-center gap-1.5"
          >
            <span className="w-2 h-2 rounded-full bg-indigo-600" />
            <span>2. Multivariate Scatter Plot</span>
          </a>
        </div>
      </div>

      {/* ─── 1. CORRELATION HEATMAP & SUB-MATRICES ─────────────────────────── */}
      <div id="technique-heatmap" className="space-y-6 pt-2">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-blue-600" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 font-serif">
                1. Correlation Heatmap & Sub-Matrices
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Pairwise Pearson correlation coefficients (r) across continuous features with domain sub-matrices
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 hidden sm:inline-block">
            Global Matrix & Sub-Grids
          </span>
        </div>

        {dynamicCorrelationData && (
          <div className="p-4 sm:p-6 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-6">
            <div className="space-y-1">
              <h4 className="text-base font-extrabold text-slate-900">
                Pairwise Pearson Correlation (r) across Continuous Variables
              </h4>
              <p className="text-xs text-slate-500">
                Interactive heatmap displaying parametric linear dependencies. Switch between the full matrix grid and ranked impact views.
              </p>
            </div>

            {/* Embedded Full Correlation Heatmap */}
            <CorrelationHeatmap dynamicData={dynamicCorrelationData} />

            {/* Viva Slide Finding & Insight Callouts for Global Matrix */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1 text-xs text-amber-950">
                <p className="font-black text-amber-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>FINDING (PRIMARY CORRELATION DRIVER):</span>
                </p>
                <p className="leading-relaxed">
                  {topCorrelations?.topDrivers?.[0] ? (
                    <>
                      Highest positive correlation in the dataset is{' '}
                      <strong>{topCorrelations.topDrivers[0].name}</strong> with{' '}
                      <strong>{topCorrelations.targetName}</strong> (r = +{topCorrelations.topDrivers[0].r}, R² = {topCorrelations.topDrivers[0].r2}),
                      explaining {((topCorrelations.topDrivers[0].r2) * 100).toFixed(0)}% of total target variance.
                    </>
                  ) : (
                    'Positive correlations indicate compounding stress multipliers across lifestyle and workload.'
                  )}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-1 text-xs text-emerald-950">
                <p className="font-black text-emerald-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <TrendingDown className="w-3.5 h-3.5" />
                  <span>INSIGHT (PROTECTIVE RESILIENCE BUFFER):</span>
                </p>
                <p className="leading-relaxed">
                  {topCorrelations?.topBuffers?.[0] ? (
                    <>
                      Strongest inverse correlation is{' '}
                      <strong>{topCorrelations.topBuffers[0].name}</strong> (r = {topCorrelations.topBuffers[0].r}),
                      functioning as an independent resilience buffer that systematically moderates stress escalation.
                    </>
                  ) : (
                    'Negative correlations identify protective resilience buffers that attenuate student strain.'
                  )}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ─── 1B: CURATED THEMATIC 3-TO-4 COLUMN MINI HEATMAPS ───────── */}
      <div className="space-y-4 pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-600" />
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 font-serif">
                1B. Focused 3-to-4 Column Mini Heatmaps
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Domain-specific sub-matrices isolating tightly coupled triads and tetrads
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono text-slate-600 bg-slate-100 px-3 py-1 rounded-xl border border-slate-200 self-start sm:self-auto font-semibold">
            {curatedCombinations.length} Thematic Clusters
          </span>
        </div>

        {/* Gallery Grid of Mini Heatmaps */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {curatedCombinations.map((combo) => (
            <MiniCorrelationHeatmap
              key={combo.id}
              columns={combo.columns}
              rows={analysisData?.rows || []}
              title={combo.title}
              subtitle={combo.subtitle}
              badge={combo.badge}
              findingText={combo.findingText}
              insightText={combo.insightText}
            />
          ))}
        </div>
      </div>

      {/* ─── 1C: INTERACTIVE CUSTOM 3-TO-4 COLUMN SUB-MATRIX EXPLORER ─── */}
      <div className="space-y-4 pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 font-serif">
                1C. Custom 3-to-4 Column Sub-Matrix Explorer
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Select any 3 or 4 columns from the dataset to dynamically compute an interactive correlation sub-matrix
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold border ${
              selectedCustomCols.length >= 3
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}>
              Selected: {selectedCustomCols.length} of 4 columns
            </span>
          </div>
        </div>

        {/* Controller Box: Presets + Column Chips */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 text-white border border-slate-800 shadow-md space-y-4">
          {/* Quick Presets Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-1">
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
              Quick Presets:
            </span>

            <button
              onClick={() => applyPreset('drivers')}
              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 transition-colors cursor-pointer"
            >
              Top 3 Drivers
            </button>

            <button
              onClick={() => applyPreset('buffers')}
              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 transition-colors cursor-pointer"
            >
              Top 3 Buffers
            </button>

            <button
              onClick={() => applyPreset('academic')}
              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-blue-300 border border-slate-700 transition-colors cursor-pointer"
            >
              Academic Triad
            </button>

            <button
              onClick={() => applyPreset('lifestyle')}
              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 transition-colors cursor-pointer"
            >
              Lifestyle Triad
            </button>
          </div>

          {/* Column Selection Chips */}
          <div className="space-y-1.5 pt-1 border-t border-slate-800">
            <p className="text-[11px] text-slate-400 font-medium">
              Click features to toggle inclusion (requires 3 to 4 features):
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {allNumericalCols.map((col) => {
                const isSelected = selectedCustomCols.includes(col)
                return (
                  <button
                    key={col}
                    onClick={() => toggleColumnSelection(col)}
                    className={`
                      px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border
                      ${isSelected
                        ? 'bg-blue-600 text-white border-blue-400 shadow-xs'
                        : 'bg-slate-800/90 text-slate-300 hover:text-white border-slate-700 hover:bg-slate-800'}
                    `}
                  >
                    {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-blue-200" />}
                    <span>{col.replace(/_/g, ' ')}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Live Rendered Custom Sub-Matrix Heatmap */}
        {selectedCustomCols.length >= 2 && (
          <div className="max-w-2xl mx-auto pt-2">
            <MiniCorrelationHeatmap
              columns={selectedCustomCols}
              rows={analysisData?.rows || []}
              title={`Custom Sub-Matrix: ${selectedCustomCols.map(c => c.replace(/_/g, ' ')).join(' × ')}`}
              subtitle={`Dynamically generated ${selectedCustomCols.length}×${selectedCustomCols.length} Pearson correlation matrix`}
              badge={`Custom ${selectedCustomCols.length}-Column Combination`}
              findingText={`This custom combination isolates inter-variable dependencies exclusively among: ${selectedCustomCols.map(c => c.replace(/_/g, ' ')).join(', ')}.`}
              insightText="Examine cell colors to identify collinear pairs. High correlation (|r| > 0.70) signifies redundant feature signals suitable for dimensionality reduction or feature engineering."
            />
          </div>
        )}
      </div>

      {/* ─── 2. MULTIVARIATE SCATTER PLOT ─────────────────────────────────── */}
      <div id="technique-scatter" className="space-y-4 pt-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-indigo-600" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 font-serif">
                2. Multivariate Scatter Plot
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Multi-dimensional scatter projection featuring cohort color grouping, linear trendlines, and faceted subgroup panels
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200 self-start sm:self-auto font-semibold">
            Cohort Color & Regression
          </span>
        </div>

        <MultivariateScatterPlot
          rows={analysisData?.rows || []}
          numericalColumns={datasetProfile?.numericalColumns || []}
          categoricalColumns={datasetProfile?.categoricalColumns || []}
          targetCol={topCorrelations?.targetCol || ''}
        />
      </div>

      {/* ─── RUNNING FOOTER / PRESENTATION STATUS ─────────────────────────── */}
      <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 font-mono">
        <div className="flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-blue-600" />
          <span>Multivariate Correlation Suite • M.Sc. IT (DS&AI) Project Architecture</span>
        </div>
        <div className="flex items-center gap-4">
          <span>Active Dataset: <strong>{fileName || 'Default'}</strong></span>
          <span>Matrix Engine: <strong>In-Browser Pearson r</strong></span>
        </div>
      </div>
    </motion.div>
  )
}
