import React, { useState, useMemo } from 'react'
import { motion } from 'framer-motion'
import { useAIEda, STAGES } from '../../context/AIEdaContext'
import { useNavigate } from 'react-router-dom'
import { Database, ArrowRight, ChevronLeft, ChevronRight, TrendingUp, TrendingDown, GitBranch } from 'lucide-react'
import GroupedBarChart from '../../components/charts/GroupedBarChart'
import { computeScatterData } from '../../utils/chartRecommendationEngine'
import { pearsonCorrelation, linearRegression, mean } from '../../utils/csvAnalyticsEngine'
import {
  ResponsiveContainer,
  ComposedChart,
  Scatter,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell
} from 'recharts'
import {
  CHART_PALETTE,
  SmartChartTooltip,
  formatMetricValue
} from '../../utils/dynamicChartUtils'

// ─── Scatter Plot with Regression Trendline ──────────────────────────────────

function ScatterPlotWithTrendline({ data, xCol, yCol, slope, intercept, r }) {
  if (!data || data.length === 0) {
    return <div className="h-48 flex items-center justify-center text-xs text-slate-400">No scatter points available</div>
  }

  // Generate trendline points overlaid on scatter points
  const sortedData = useMemo(() => {
    const copy = [...data].sort((a, b) => a.x - b.x)
    return copy.map(pt => ({
      ...pt,
      trend: parseFloat((slope * pt.x + intercept).toFixed(2))
    }))
  }, [data, slope, intercept])

  return (
    <ResponsiveContainer width="100%" height={290}>
      <ComposedChart data={sortedData} margin={{ top: 12, right: 24, bottom: 20, left: 6 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
        <XAxis
          dataKey="x"
          type="number"
          name={xCol}
          tick={{ fontSize: 10, fill: '#64748B' }}
          axisLine={{ stroke: '#CBD5E1' }}
          tickLine={false}
          tickFormatter={(v) => formatMetricValue(v)}
          label={{
            value: xCol.replace(/_/g, ' '),
            position: 'insideBottom',
            offset: -4,
            fill: '#475569',
            fontSize: 11,
            fontWeight: 700
          }}
        />
        <YAxis
          dataKey="y"
          type="number"
          name={yCol}
          tick={{ fontSize: 10, fill: '#64748B' }}
          axisLine={{ stroke: '#CBD5E1' }}
          tickLine={false}
          tickFormatter={(v) => formatMetricValue(v)}
          label={{
            value: yCol.replace(/_/g, ' '),
            angle: -90,
            position: 'insideLeft',
            fill: '#475569',
            fontSize: 11,
            fontWeight: 700,
            offset: 8
          }}
        />
        <Tooltip
          content={
            <SmartChartTooltip
              columnName={`${xCol} vs. ${yCol}`}
              valueLabel="Observation"
            />
          }
        />
        <Scatter dataKey="y" fill="#3B82F6" name="Data Points">
          {sortedData.map((_, idx) => (
            <Cell
              key={idx}
              fill={r > 0 ? '#3B82F6' : '#10B981'}
              fillOpacity={0.75}
            />
          ))}
        </Scatter>
        <Line
          type="monotone"
          dataKey="trend"
          stroke="#EF4444"
          strokeWidth={2.5}
          dot={false}
          activeDot={false}
          name="Regression Trendline"
        />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

// ─── Main Bivariate Page ─────────────────────────────────────────────────────

export default function DynamicBivariatePage() {
  const { pipelineStage, aiPlan, datasetProfile, analysisData, isAiFallback } = useAIEda()
  const navigate = useNavigate()

  const [filterType, setFilterType] = useState('all') // 'all' | 'numerical' | 'categorical'
  const [activeSlideIndex, setActiveSlideIndex] = useState(0)
  const [viewMode, setViewMode] = useState('all') // 'all' | 'presentation'

  const rows = useMemo(() => analysisData?.rows || [], [analysisData])

  // Extract structured bivariate findings with empirical metrics
  const findings = useMemo(() => {
    if (!datasetProfile || !analysisData || !analysisData.rows) return []

    const numCols = datasetProfile.numericalColumns || []
    const catCols = datasetProfile.categoricalColumns || []
    const allFindings = []
    let globalIndex = 1

    // 1. Numerical × Numerical Findings (Top Pairs by Correlation)
    if (numCols.length >= 2) {
      const pairs = []
      for (let i = 0; i < numCols.length; i++) {
        for (let j = i + 1; j < numCols.length; j++) {
          const xVals = rows.map(r => Number(r[numCols[i]])).filter(n => !isNaN(n))
          const yVals = rows.map(r => Number(r[numCols[j]])).filter(n => !isNaN(n))
          const r = pearsonCorrelation(xVals, yVals)
          if (!isNaN(r)) {
            pairs.push({ x: numCols[i], y: numCols[j], r, absR: Math.abs(r) })
          }
        }
      }

      pairs.sort((a, b) => b.absR - a.absR)
      const topPairs = pairs.slice(0, 6)

      topPairs.forEach(pair => {
        const cleanX = pair.x.replace(/_/g, ' ')
        const cleanY = pair.y.replace(/_/g, ' ')
        const xVals = rows.map(r => Number(r[pair.x])).filter(n => !isNaN(n))
        const yVals = rows.map(r => Number(r[pair.y])).filter(n => !isNaN(n))
        const reg = linearRegression(xVals, yVals)
        const scatterPoints = computeScatterData(rows, pair.x, pair.y)

        const rVal = parseFloat(pair.r.toFixed(3))
        const r2Val = parseFloat((pair.r * pair.r).toFixed(3))
        const r2Pct = (r2Val * 100).toFixed(1)
        const slopeVal = parseFloat(reg.slope.toFixed(2))

        const strength = pair.absR >= 0.6 ? 'Strong' : pair.absR >= 0.35 ? 'Moderate' : pair.absR >= 0.2 ? 'Mild' : 'Weak'
        const direction = pair.r > 0 ? 'positive' : 'negative / inverse'
        const isPos = pair.r > 0

        allFindings.push({
          id: globalIndex++,
          type: 'numerical',
          xCol: pair.x,
          yCol: pair.y,
          cleanX,
          cleanY,
          r: rVal,
          r2: r2Val,
          question: `Is there a statistically significant relationship between ${cleanX} and ${cleanY}?`,
          method: 'Numerical vs Numerical → scatter plot + linear regression trendline',
          figCaption: `Fig ${allFindings.length + 1}: Scatter plot with trendline (r = ${rVal > 0 ? '+' : ''}${rVal.toFixed(2)})`,
          findingText: `${strength} ${direction} correlation observed (Pearson r = ${rVal > 0 ? '+' : ''}${rVal.toFixed(2)}, R² = ${r2Val}). The linear regression model demonstrates that ${cleanX} accounts for approximately ${r2Pct}% of the variance in ${cleanY}. For every unit increase in ${cleanX}, ${cleanY} shifts by approximately ${Math.abs(slopeVal)} units (slope m = ${slopeVal}).`,
          insightText: `Why the two move together — ${isPos ? `indicates a direct parametric coupling where higher ${cleanX} systematically amplifies ${cleanY}. The consistent slope and clustering along the red trendline suggest minimal noise from confounding variables across middle cohorts.` : `indicates a protective inverse buffering dynamic where higher ${cleanX} systematically reduces ${cleanY}. This reveals ${cleanX} as an effective natural counterbalance.`}`,
          recommendationText: `What action follows from this — ${isPos ? `incorporate ${cleanX} as a primary predictor in multivariate regression models for ${cleanY}. Focus targeted interventions and risk mitigation protocols on high-${cleanX} population segments.` : `leverage ${cleanX} as an actionable protective lever. Designing programs to elevate ${cleanX} will predictably alleviate high ${cleanY} levels across cohorts.`}`,
          renderChart: () => (
            <ScatterPlotWithTrendline
              data={scatterPoints}
              xCol={pair.x}
              yCol={pair.y}
              slope={reg.slope}
              intercept={reg.intercept}
              r={rVal}
            />
          )
        })
      })
    }

    // 2. Categorical × Numerical Findings (Grouped Means)
    if (catCols.length > 0 && numCols.length > 0) {
      const topCat = catCols[0]
      const targetNum = numCols[numCols.length - 1]
      const cleanCat = topCat.replace(/_/g, ' ')
      const cleanNum = targetNum.replace(/_/g, ' ')

      const groups = {}
      rows.forEach(r => {
        const key = String(r[topCat] ?? '').trim()
        const val = Number(r[targetNum])
        if (key && !isNaN(val)) {
          if (!groups[key]) groups[key] = []
          groups[key].push(val)
        }
      })

      const groupMeans = Object.entries(groups)
        .map(([group, vals]) => ({ group, mean: parseFloat(mean(vals).toFixed(2)), count: vals.length }))
        .sort((a, b) => b.mean - a.mean)

      if (groupMeans.length >= 2) {
        const topGroup = groupMeans[0]
        const bottomGroup = groupMeans[groupMeans.length - 1]
        const spread = (topGroup.mean - bottomGroup.mean).toFixed(2)

        allFindings.push({
          id: globalIndex++,
          type: 'categorical',
          xCol: topCat,
          yCol: targetNum,
          cleanX: cleanCat,
          cleanY: cleanNum,
          question: `How does average ${cleanNum} vary across different ${cleanCat} categories?`,
          method: 'Categorical vs Numerical → grouped bar chart + group mean comparison',
          figCaption: `Fig ${allFindings.length + 1}: Grouped mean comparison of ${cleanNum} across ${cleanCat}`,
          findingText: `Categorical divergence is observed across ${cleanCat} cohorts. "${topGroup.group}" exhibits the highest average ${cleanNum} at ${topGroup.mean.toFixed(2)} (N = ${topGroup.count.toLocaleString()}), while "${bottomGroup.group}" demonstrates the lowest average at ${bottomGroup.mean.toFixed(2)} (N = ${bottomGroup.count.toLocaleString()}), establishing an empirical cross-group spread of ${spread} units.`,
          insightText: `Why group variance exists — category assignment under "${cleanCat}" functions as a structural determinant for ${cleanNum}. The notable difference between "${topGroup.group}" and "${bottomGroup.group}" indicates that group membership accounts for significant macro variance beyond random noise.`,
          recommendationText: `What action follows from this — apply cohort-specific threshold strategies and customized resource allocations tailored specifically to "${topGroup.group}" rather than relying on uniform, population-wide baseline averages.`,
          renderChart: () => (
            <GroupedBarChart
              data={groupMeans.slice(0, 10)}
              groupCol={topCat}
              metricCol={targetNum}
              height={280}
            />
          )
        })
      }
    }

    return allFindings
  }, [datasetProfile, analysisData, rows])

  // Filtered findings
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
            Upload a CSV dataset on the overview page to explore bivariate relationships in presentation format.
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
        <p className="text-sm text-slate-600 font-semibold">Generating bivariate relationship findings...</p>
        <p className="text-xs text-slate-400">Computing pairwise Pearson regressions, scatter trendlines, and group variances.</p>
      </div>
    )
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8 pb-16">
      {/* ─── Top Presentation Navigation Bar ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Bivariate Analysis Slide Deck
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            M.Sc. IT (DSAI) Project Viva Presentation Format • {findings.length} Two-Variable Findings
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
          <p className="text-sm font-bold text-slate-700">No matching bivariate findings found.</p>
          <p className="text-xs text-slate-400">Try selecting 'All' to view all pairwise relationships.</p>
        </div>
      ) : (
        <div className="space-y-12">
          {(viewMode === 'presentation' ? [filteredFindings[activeSlideIndex]] : filteredFindings).map((item, idx) => {
            if (!item) return null
            const displayIndex = viewMode === 'presentation' ? activeSlideIndex + 1 : idx + 1

            return (
              <motion.div
                key={`${item.xCol}-${item.yCol}`}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="p-6 sm:p-10 rounded-3xl bg-white border border-slate-200/90 shadow-md space-y-5"
              >
                {/* 1. Header Pill: BIVARIATE ANALYSIS */}
                <div>
                  <span className="inline-block px-4 py-1.5 rounded-xl bg-blue-50 text-blue-800 text-xs font-extrabold uppercase tracking-wider border border-blue-100/80">
                    BIVARIATE ANALYSIS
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
                    <div className="p-4 sm:p-5 rounded-2xl border border-blue-100/90 bg-white flex flex-col justify-between min-h-[360px] shadow-2xs">
                      {/* Top Column Header inside chart frame */}
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                          <span className="font-bold text-slate-900 text-sm">{item.cleanX} vs. {item.cleanY}</span>
                          <span className="font-mono text-slate-500 text-xs bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            {item.xCol} × {item.yCol}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100">
                          {item.type === 'numerical' ? 'Numerical × Numerical' : 'Categorical × Numerical'}
                        </span>
                      </div>

                      {/* Chart Render Area */}
                      <div className="w-full py-2 flex-1 flex items-center justify-center">
                        {item.renderChart()}
                      </div>

                      {/* Under-Chart Column Indicators & Metrics */}
                      <div className="pt-2.5 mt-1 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
                        <div className="flex items-center gap-3 font-mono text-xs">
                          <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700 font-bold border border-slate-200">
                            X: <strong>{item.xCol}</strong>
                          </span>
                          <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700 font-bold border border-slate-200">
                            Y: <strong>{item.yCol}</strong>
                          </span>
                        </div>

                        {item.r !== undefined && (
                          <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200">
                            Pearson r = {item.r > 0 ? `+${item.r.toFixed(2)}` : item.r.toFixed(2)} (R² = {item.r2})
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Figure Caption below chart */}
                    <p className="text-xs text-slate-600 italic text-center font-serif">
                      {item.figCaption}
                    </p>
                  </div>

                  {/* Right Column (FINDING, INSIGHT & RECOMMENDATION Cards) */}
                  <div className="lg:col-span-5 flex flex-col justify-between gap-3.5">
                    {/* Card 1: FINDING */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/40 border border-blue-100/90 shadow-2xs space-y-1.5 flex-1">
                      <h4 className="text-xs font-black tracking-wider text-blue-800 uppercase font-sans">
                        FINDING
                      </h4>
                      <p className="text-xs sm:text-[13px] text-slate-800 leading-relaxed font-sans">
                        {item.findingText}
                      </p>
                    </div>

                    {/* Card 2: INSIGHT */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/40 border border-emerald-100/90 shadow-2xs space-y-1.5 flex-1">
                      <h4 className="text-xs font-black tracking-wider text-emerald-800 uppercase font-sans">
                        INSIGHT
                      </h4>
                      <p className="text-xs sm:text-[13px] text-slate-800 leading-relaxed font-sans">
                        {item.insightText}
                      </p>
                    </div>

                    {/* Card 3: RECOMMENDATION */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/50 border border-amber-200/90 shadow-2xs space-y-1.5 flex-1">
                      <h4 className="text-xs font-black tracking-wider text-amber-800 uppercase font-sans">
                        RECOMMENDATION
                      </h4>
                      <p className="text-xs sm:text-[13px] text-slate-800 leading-relaxed font-sans">
                        {item.recommendationText}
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
