import React, { useState, useMemo } from 'react'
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
  Sparkles, 
  TrendingUp, 
  TrendingDown, 
  Sliders, 
  Layers, 
  Info, 
  Activity, 
  Maximize2 
} from 'lucide-react'
import { pearsonCorrelation, linearRegression, mean } from '../../utils/csvAnalyticsEngine'
import { formatMetricValue } from '../../utils/dynamicChartUtils'

/**
 * MultivariateScatterPlot
 * Renders an interactive 3D/4D multi-dimensional scatter projection with:
 * - X-Axis (Numerical feature)
 * - Y-Axis (Numerical feature)
 * - Color / Hue (3rd dimension: categorical cohort or 3-tier quantile)
 * - Bubble Size (4th dimension: optional continuous metric)
 * - Linear Regression Trendline Overlay
 * - Interactive Feature Selectors & Presets
 */
export default function MultivariateScatterPlot({
  rows = [],
  numericalColumns = [],
  categoricalColumns = [],
  defaultX = '',
  defaultY = '',
  defaultColor = '',
  defaultSize = '',
  targetCol = ''
}) {
  const numCols = numericalColumns || []
  const catCols = categoricalColumns || []

  // Fallback defaults
  const initialX = defaultX || numCols[0] || 'Feature_1'
  const initialY = defaultY || targetCol || numCols[1] || numCols[0] || 'Feature_2'
  const initialColor = defaultColor || catCols[0] || numCols[2] || 'Uniform'
  const initialSize = defaultSize || 'Uniform'

  const [xCol, setXCol] = useState(initialX)
  const [yCol, setYCol] = useState(initialY)
  const [colorCol, setColorCol] = useState(initialColor)
  const [sizeCol, setSizeCol] = useState(initialSize)
  const [scatterMode, setScatterMode] = useState('color') // 'color' | 'faceted'

  // Ensure selected columns are valid
  const activeX = numCols.includes(xCol) ? xCol : (numCols[0] || '')
  const activeY = numCols.includes(yCol) ? yCol : (numCols[1] || numCols[0] || '')

  // Color palette for 3rd dimension cohorts
  const COHORT_COLORS = {
    High: '#EF4444',      // Rose / Alert
    Elevated: '#EF4444',
    Critical: '#EF4444',
    Tier3: '#EF4444',
    
    Moderate: '#F59E0B',  // Amber / Medium
    Medium: '#F59E0B',
    Standard: '#3B82F6',  // Blue / Standard
    Tier2: '#3B82F6',
    
    Low: '#10B981',       // Emerald / Optimal
    Optimal: '#10B981',
    Tier1: '#10B981'
  }

  // Pre-process and downsample data points for smooth responsive rendering
  const { points, regression, colorCategories, stats } = useMemo(() => {
    if (!rows || rows.length === 0 || !activeX || !activeY) {
      return { points: [], regression: null, colorCategories: [], stats: null }
    }

    const validRows = rows.filter(r => {
      const vx = Number(r[activeX])
      const vy = Number(r[activeY])
      return !isNaN(vx) && !isNaN(vy)
    })

    if (validRows.length < 2) {
      return { points: [], regression: null, colorCategories: [], stats: null }
    }

    const allX = validRows.map(r => Number(r[activeX]))
    const allY = validRows.map(r => Number(r[activeY]))

    // Pearson Correlation & Regression fit
    const rVal = pearsonCorrelation(allX, allY)
    const { slope = 0, intercept = 0 } = linearRegression(allX, allY)

    // Pre-calculate 3rd dimension tiers if colorCol is numerical
    const isColorColNum = numCols.includes(colorCol) && colorCol !== 'Uniform'
    let colorTier1 = 0
    let colorTier2 = 0
    if (isColorColNum) {
      const colorVals = validRows.map(r => Number(r[colorCol])).filter(n => !isNaN(n)).sort((a, b) => a - b)
      colorTier1 = colorVals[Math.floor(colorVals.length * 0.33)] || 0
      colorTier2 = colorVals[Math.floor(colorVals.length * 0.67)] || 0
    }

    // Size normalization min/max
    const isSizeNum = numCols.includes(sizeCol) && sizeCol !== 'Uniform'
    let minSize = 0
    let maxSize = 1
    if (isSizeNum) {
      const sizeVals = validRows.map(r => Number(r[sizeCol])).filter(n => !isNaN(n))
      minSize = Math.min(...sizeVals)
      maxSize = Math.max(...sizeVals)
    }

    // Downsample up to 120 points for fluid rendering
    const maxRenderPoints = 120
    const step = Math.max(1, Math.floor(validRows.length / maxRenderPoints))
    const pts = []
    const distinctColors = new Set()

    for (let i = 0; i < validRows.length && pts.length < maxRenderPoints; i += step) {
      const row = validRows[i]
      const x = Number(row[activeX])
      const y = Number(row[activeY])

      // Determine 3rd Dimension Color & Category
      let category = 'Overall'
      let color = '#3B82F6'

      if (colorCol === 'Uniform') {
        category = 'All Records'
        color = rVal > 0 ? '#3B82F6' : '#10B981'
      } else if (isColorColNum) {
        const cVal = Number(row[colorCol])
        if (cVal <= colorTier1) {
          category = `Low ${colorCol.replace(/_/g, ' ')}`
          color = COHORT_COLORS.Low
        } else if (cVal <= colorTier2) {
          category = `Mid ${colorCol.replace(/_/g, ' ')}`
          color = COHORT_COLORS.Standard
        } else {
          category = `High ${colorCol.replace(/_/g, ' ')}`
          color = COHORT_COLORS.High
        }
      } else if (row[colorCol]) {
        category = String(row[colorCol])
        color = COHORT_COLORS[category] || '#6366F1'
      }

      distinctColors.add(category)

      // Determine 4th Dimension Size
      let sizeRatio = 6
      let rawZ = null
      if (isSizeNum) {
        rawZ = Number(row[sizeCol])
        if (!isNaN(rawZ)) {
          const norm = (rawZ - minSize) / (maxSize - minSize || 1)
          sizeRatio = 4 + norm * 10
        }
      }

      // Linear trendline point
      const trend = parseFloat((slope * x + intercept).toFixed(2))

      pts.push({
        id: i + 1,
        x,
        y,
        trend,
        category,
        color,
        size: sizeRatio,
        rawZ,
        rawRow: row
      })
    }

    // Sort by X for proper continuous trendline drawing
    pts.sort((a, b) => a.x - b.x)

    return {
      points: pts,
      regression: { slope, intercept, r: rVal, r2: parseFloat((rVal * rVal).toFixed(3)) },
      colorCategories: Array.from(distinctColors),
      stats: {
        totalRows: validRows.length,
        sampledCount: pts.length,
        xMean: mean(allX).toFixed(1),
        yMean: mean(allY).toFixed(1)
      }
    }
  }, [rows, activeX, activeY, colorCol, sizeCol, numCols])

  // Custom Rich Multivariate Tooltip
  const CustomScatterTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload
      return (
        <div className="p-3 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 text-xs space-y-1.5 min-w-[200px]">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1">
            <span className="font-mono text-[10px] text-slate-400 font-bold">Record #{data.id}</span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold" style={{ backgroundColor: `${data.color}25`, color: data.color }}>
              {data.category}
            </span>
          </div>
          <div className="space-y-0.5 font-medium">
            <p className="flex justify-between gap-4">
              <span className="text-slate-400">{activeX.replace(/_/g, ' ')}:</span>
              <strong className="text-white font-mono">{formatMetricValue(data.x)}</strong>
            </p>
            <p className="flex justify-between gap-4">
              <span className="text-slate-400">{activeY.replace(/_/g, ' ')}:</span>
              <strong className="text-teal-300 font-mono">{formatMetricValue(data.y)}</strong>
            </p>
            {data.rawZ !== null && (
              <p className="flex justify-between gap-4">
                <span className="text-slate-400">{sizeCol.replace(/_/g, ' ')} (Size):</span>
                <strong className="text-amber-300 font-mono">{formatMetricValue(data.rawZ)}</strong>
              </p>
            )}
            <p className="flex justify-between gap-4 pt-0.5 border-t border-slate-800 text-[10px] text-slate-400">
              <span>Model Expected:</span>
              <span className="font-mono text-rose-300">{data.trend}</span>
            </p>
          </div>
        </div>
      )
    }
    return null
  }

  // 1-Click Scenario Presets
  const applyPreset = (type) => {
    if (type === 'workload_target') {
      const x = numCols.find(c => /study|screen|work|hour/i.test(c)) || numCols[0]
      const y = numCols.find(c => /stress|target|score|anxiety/i.test(c)) || numCols[1]
      const c = numCols.find(c => c !== x && c !== y && /anxiety|pressure|exam/i.test(c)) || catCols[0] || 'Uniform'
      setXCol(x)
      setYCol(y)
      setColorCol(c)
    } else if (type === 'sleep_stress') {
      const x = numCols.find(c => /sleep|rest|support/i.test(c)) || numCols[0]
      const y = numCols.find(c => /stress|score|target/i.test(c)) || numCols[1]
      const c = numCols.find(c => c !== x && c !== y && /study|screen/i.test(c)) || 'Uniform'
      setXCol(x)
      setYCol(y)
      setColorCol(c)
    } else if (type === 'academic_gpa') {
      const x = numCols.find(c => /study|hour/i.test(c)) || numCols[0]
      const y = numCols.find(c => /gpa|grade|score/i.test(c)) || numCols[1]
      const c = numCols.find(c => /stress|level|status/i.test(c)) || catCols[0] || 'Uniform'
      setXCol(x)
      setYCol(y)
      setColorCol(c)
    }
  }

  return (
    <div className="p-4 sm:p-6 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-5">
      {/* 1. Header & Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200/80">
              Multivariate Scatter Projection
            </span>
            <span className="text-xs font-mono text-slate-500 font-semibold">
              X × Y × Cohort ({points.length} sampled points)
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-black text-slate-900 font-serif mt-1">
            {activeX.replace(/_/g, ' ')} vs. {activeY.replace(/_/g, ' ')}
          </h3>
          <p className="text-xs text-slate-500 font-medium">
            Multi-dimensional scatter plot displaying observation-level dispersion with linear regression trendline
          </p>
        </div>

        {/* Statistical KPI Badges & Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto text-xs">
          {/* Mode Switcher */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs mr-1">
            <button
              onClick={() => setScatterMode('color')}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                scatterMode === 'color'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Colour-Coded
            </button>
            <button
              onClick={() => setScatterMode('faceted')}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                scatterMode === 'faceted'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Faceted Grid
            </button>
          </div>

          {regression && (
            <>
              <span className={`px-2.5 py-1 rounded-xl font-mono font-bold border flex items-center gap-1 ${
                regression.r > 0 
                  ? 'bg-rose-50 text-rose-800 border-rose-200' 
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}>
                {regression.r > 0 ? <TrendingUp className="w-3.5 h-3.5 text-rose-600" /> : <TrendingDown className="w-3.5 h-3.5 text-emerald-600" />}
                <span>r = {regression.r > 0 ? `+${regression.r.toFixed(2)}` : regression.r.toFixed(2)}</span>
              </span>

              <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 font-mono font-bold border border-slate-200">
                R² = {regression.r2}
              </span>
            </>
          )}
        </div>
      </div>

      {/* 2. Interactive Column Pickers Toolbar */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Dropdown Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          {/* X-Axis Selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-bold text-[11px] uppercase tracking-wider">X-Axis:</span>
            <select
              value={activeX}
              onChange={(e) => setXCol(e.target.value)}
              className="bg-white border border-slate-300 text-slate-900 rounded-lg px-2 py-1 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer shadow-2xs"
            >
              {numCols.map((c, i) => (
                <option key={i} value={c}>{c.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>

          {/* Y-Axis Selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-bold text-[11px] uppercase tracking-wider">Y-Axis:</span>
            <select
              value={activeY}
              onChange={(e) => setYCol(e.target.value)}
              className="bg-white border border-slate-300 text-slate-900 rounded-lg px-2 py-1 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer shadow-2xs"
            >
              {numCols.map((c, i) => (
                <option key={i} value={c}>{c.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>

          {/* Color Dimension Selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-bold text-[11px] uppercase tracking-wider">Color (3rd Dim):</span>
            <select
              value={colorCol}
              onChange={(e) => setColorCol(e.target.value)}
              className="bg-white border border-slate-300 text-slate-900 rounded-lg px-2 py-1 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer shadow-2xs"
            >
              <option value="Uniform">Uniform Palette</option>
              {catCols.map((c, i) => (
                <option key={`cat-${i}`} value={c}>{c.replace(/_/g, ' ')} (Categorical)</option>
              ))}
              {numCols.filter(c => c !== activeX && c !== activeY).map((c, i) => (
                <option key={`num-${i}`} value={c}>{c.replace(/_/g, ' ')} (Quantiles)</option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Presets */}
        <div className="flex items-center gap-1.5 text-[11px]">
          <span className="text-slate-400 font-bold flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-500" /> Presets:
          </span>
          <button
            onClick={() => applyPreset('workload_target')}
            className="px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-200 transition-colors cursor-pointer"
          >
            Workload × Stress
          </button>
          <button
            onClick={() => applyPreset('sleep_stress')}
            className="px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-200 transition-colors cursor-pointer"
          >
            Sleep Buffer
          </button>
          <button
            onClick={() => applyPreset('academic_gpa')}
            className="px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-200 transition-colors cursor-pointer"
          >
            Study × GPA
          </button>
        </div>
      </div>

      {/* 3. Main Chart Canvas Area (Colour-Coded vs Faceted Grid) */}
      {scatterMode === 'color' ? (
        // VIEW A: SINGLE COLOUR-CODED SCATTER PLOT
        <div className="w-full h-80 pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={points} margin={{ top: 10, right: 24, bottom: 24, left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis
                dataKey="x"
                type="number"
                domain={['auto', 'auto']}
                name={activeX}
                tick={{ fontSize: 10, fill: '#64748B' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
                tickFormatter={(v) => formatMetricValue(v)}
                label={{
                  value: activeX.replace(/_/g, ' '),
                  position: 'insideBottom',
                  offset: -12,
                  fill: '#475569',
                  fontSize: 11,
                  fontWeight: 700
                }}
              />
              <YAxis
                dataKey="y"
                type="number"
                domain={['auto', 'auto']}
                name={activeY}
                tick={{ fontSize: 10, fill: '#64748B' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
                tickFormatter={(v) => formatMetricValue(v)}
                label={{
                  value: activeY.replace(/_/g, ' '),
                  angle: -90,
                  position: 'insideLeft',
                  fill: '#475569',
                  fontSize: 11,
                  fontWeight: 700,
                  offset: 8
                }}
              />
              <Tooltip content={<CustomScatterTooltip />} />
              
              {/* Scatter Data Points with dynamic 3rd dimension colors */}
              <Scatter dataKey="y" name="Observations">
                {points.map((pt, idx) => (
                  <Cell
                    key={idx}
                    fill={pt.color}
                    fillOpacity={0.75}
                    stroke={pt.color}
                    strokeWidth={1.2}
                  />
                ))}
              </Scatter>

              {/* Regression Trendline */}
              <Line
                type="linear"
                dataKey="trend"
                stroke="#EF4444"
                strokeWidth={2.5}
                dot={false}
                activeDot={false}
                name="Linear Fit"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        // VIEW B: FACETED SCATTER GRID (Side-by-side panels by Cohort)
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
          {colorCategories.map((catName, cIdx) => {
            const catPts = points.filter(p => p.category === catName)
            const catColor = catPts[0]?.color || COHORT_COLORS[catName] || '#3B82F6'
            const catAllX = catPts.map(p => p.x)
            const catAllY = catPts.map(p => p.y)
            const catR = catAllX.length > 2 ? pearsonCorrelation(catAllX, catAllY) : 0
            const catReg = catAllX.length > 2 ? linearRegression(catAllX, catAllY) : { slope: 0, intercept: 0 }

            const facetPts = [...catPts].sort((a, b) => a.x - b.x).map(p => ({
              ...p,
              localTrend: parseFloat((catReg.slope * p.x + catReg.intercept).toFixed(2))
            }))

            return (
              <div key={cIdx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2">
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                  <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: catColor }} />
                    <span>Facet: {catName}</span>
                  </span>
                  <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    catR > 0.25 ? 'bg-rose-50 text-rose-700' :
                    catR < -0.1 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-700'
                  }`}>
                    r = {catR > 0 ? `+${catR.toFixed(2)}` : catR.toFixed(2)} ({catPts.length} pts)
                  </span>
                </div>

                <div className="w-full h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={facetPts} margin={{ top: 8, right: 10, bottom: 15, left: -10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                      <XAxis
                        dataKey="x"
                        type="number"
                        domain={['auto', 'auto']}
                        tick={{ fontSize: 9, fill: '#64748B' }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <YAxis
                        dataKey="y"
                        type="number"
                        domain={['auto', 'auto']}
                        tick={{ fontSize: 9, fill: '#64748B' }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <Tooltip content={<CustomScatterTooltip />} />
                      <Scatter dataKey="y">
                        {facetPts.map((_, pIdx) => (
                          <Cell key={pIdx} fill={catColor} fillOpacity={0.8} />
                        ))}
                      </Scatter>
                      <Line
                        type="linear"
                        dataKey="localTrend"
                        stroke="#EF4444"
                        strokeWidth={2}
                        dot={false}
                        activeDot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* 4. Cohort Legend & Under-Chart Footers */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
        {/* Cohort Legend */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-slate-500 text-[11px] uppercase tracking-wider">Cohort Color:</span>
          {colorCategories.map((cat, idx) => (
            <span key={idx} className="flex items-center gap-1.5 font-medium text-slate-700 text-xs">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{
                  backgroundColor: COHORT_COLORS[cat] || (cat.includes('Low') ? '#10B981' : cat.includes('Mid') ? '#3B82F6' : '#EF4444')
                }}
              />
              <span>{cat}</span>
            </span>
          ))}
          <span className="text-slate-300">•</span>
          <span className="flex items-center gap-1 text-slate-600 font-medium">
            <span className="w-3.5 h-0.5 bg-rose-500 rounded-full inline-block" />
            <span>Regression Trendline (y = {regression?.slope}x + {regression?.intercept})</span>
          </span>
        </div>

        <span className="font-mono text-[11px] text-slate-400">
          X: <strong>{activeX}</strong> • Y: <strong>{activeY}</strong>
        </span>
      </div>

      {/* 5. Viva Finding & Insight Callout Box */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-950 space-y-1">
          <span className="font-black text-amber-800 uppercase tracking-wider text-[10px] block">
            FINDING (MULTI-FACTOR DISPERSION):
          </span>
          <p className="leading-relaxed">
            {regression && regression.r > 0 ? (
              <>
                Linear progression indicates that higher <strong>{activeX.replace(/_/g, ' ')}</strong> correlates positively with <strong>{activeY.replace(/_/g, ' ')}</strong> (r = +{regression.r.toFixed(2)}). Points in the elevated cohort cluster disproportionately toward the upper right quadrant.
              </>
            ) : (
              <>
                Inverse slope confirms that <strong>{activeX.replace(/_/g, ' ')}</strong> exhibits a negative/protective relationship against <strong>{activeY.replace(/_/g, ' ')}</strong> (r = {regression?.r?.toFixed(2)}), with optimal cohort points concentrated in the lower zone.
              </>
            )}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-950 space-y-1">
          <span className="font-black text-blue-800 uppercase tracking-wider text-[10px] block">
            INSIGHT (SUBGROUP INTERACTION):
          </span>
          <p className="leading-relaxed">
            Examining the distribution across <strong>{colorCol.replace(/_/g, ' ')}</strong> reveals whether the primary linear trajectory holds uniformly or experiences subgroup heterogeneity. Outliers deviating from the red regression line represent prime targets for individualized intervention.
          </p>
        </div>
      </div>
    </div>
  )
}
