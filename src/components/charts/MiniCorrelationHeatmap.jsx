import React, { useState, useMemo } from 'react'
import { motion } from 'framer-motion'
import { Activity, Sparkles, TrendingUp, TrendingDown, Layers, Info } from 'lucide-react'
import { pearsonCorrelation } from '../../utils/csvAnalyticsEngine'

/**
 * MiniCorrelationHeatmap
 * Renders a focused 3 to 4 column correlation sub-matrix with color-coded cells,
 * live hover inspector, under-chart metrics, and academic Viva Finding/Insight notes.
 */
export default function MiniCorrelationHeatmap({
  columns = [],
  rows = [],
  title = 'Feature Sub-Matrix',
  subtitle = '3 to 4 column correlation interaction',
  badge = '3-Column Cluster',
  findingText = '',
  insightText = '',
  onSelectPair = null
}) {
  const [hoveredCell, setHoveredCell] = useState(null)

  // Compute sub-matrix and column summary metrics
  const { matrix, validCols, shortLabels, strongestPair, strongestBuffer, avgAbsR } = useMemo(() => {
    const valid = (columns || []).filter(c => typeof c === 'string' && c.trim().length > 0).slice(0, 4)
    if (valid.length < 2 || !rows || rows.length === 0) {
      return { matrix: [], validCols: [], shortLabels: [], strongestPair: null, strongestBuffer: null, avgAbsR: 0 }
    }

    // Pre-extract numerical values for efficiency
    const columnVals = {}
    valid.forEach(col => {
      columnVals[col] = rows.map(r => Number(r[col])).filter(n => !isNaN(n))
    })

    const mat = []
    let maxR = -1
    let bestPair = null
    let minR = 1
    let bestBuffer = null
    let sumAbsR = 0
    let pairCount = 0

    for (let i = 0; i < valid.length; i++) {
      const row = []
      const colA = valid[i]
      for (let j = 0; j < valid.length; j++) {
        const colB = valid[j]
        if (i === j) {
          row.push(1.0)
        } else {
          const r = pearsonCorrelation(columnVals[colA], columnVals[colB])
          row.push(r)

          // Only consider upper triangle for pair stats
          if (i < j) {
            sumAbsR += Math.abs(r)
            pairCount++
            if (r > maxR) {
              maxR = r
              bestPair = { colA, colB, r }
            }
            if (r < minR) {
              minR = r
              bestBuffer = { colA, colB, r }
            }
          }
        }
      }
      mat.push(row)
    }

    // Short abbreviations for table headers
    const shorts = valid.map(c => {
      const clean = c.replace(/_/g, ' ')
      const words = clean.split(' ')
      if (words.length === 1) return clean.slice(0, 8)
      if (words.length === 2) return `${words[0].slice(0, 4)} ${words[1].slice(0, 4)}`
      return words.map(w => w[0]).join('').toUpperCase() + ' (' + words[0].slice(0, 3) + ')'
    })

    return {
      matrix: mat,
      validCols: valid,
      shortLabels: shorts,
      strongestPair: bestPair,
      strongestBuffer: bestBuffer && bestBuffer.r < 0 ? bestBuffer : null,
      avgAbsR: pairCount > 0 ? parseFloat((sumAbsR / pairCount).toFixed(2)) : 0
    }
  }, [columns, rows])

  // Cell color utility based on Pearson correlation value
  const getCellColor = (val) => {
    if (val === 1.0) return 'bg-slate-900 text-white font-bold'
    if (val >= 0.50) return 'bg-rose-500 text-white font-bold'
    if (val >= 0.25) return 'bg-amber-400 text-slate-900 font-bold'
    if (val >= 0.10) return 'bg-blue-100 text-blue-900 font-semibold'
    if (val > -0.10) return 'bg-slate-100 text-slate-600 font-medium'
    if (val > -0.25) return 'bg-teal-50 text-teal-800 font-medium'
    if (val > -0.50) return 'bg-teal-200 text-teal-900 font-semibold'
    return 'bg-teal-600 text-white font-bold'
  }

  // Format cell correlation display number
  const formatR = (val) => {
    if (val === 1.0) return '1.0'
    if (typeof val !== 'number' || isNaN(val)) return '—'
    return val > 0 ? `+${val.toFixed(2)}` : val.toFixed(2)
  }

  if (validCols.length < 2) {
    return (
      <div className="p-6 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
        <p className="text-xs font-bold text-slate-700">{title}</p>
        <p className="text-xs text-slate-400">At least 2 numerical columns required to render sub-matrix.</p>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-4">
      {/* 1. Header & Badge */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200/80">
            {badge || `${validCols.length}-Column Sub-Matrix`}
          </span>
          <span className="text-[10px] font-mono text-slate-400 font-semibold">
            {validCols.length}×{validCols.length} Grid
          </span>
        </div>
        <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
          {title}
        </h4>
        <p className="text-xs text-slate-500 font-medium line-clamp-1">
          {subtitle}
        </p>
      </div>

      {/* 2. Mini Heatmap Grid Area */}
      <div className="w-full overflow-x-auto custom-scrollbar pt-1 pb-1">
        <div className="min-w-[280px]">
          {/* Top Header Row with Full Column Names */}
          <div
            className="grid gap-1 pb-1.5 border-b border-slate-100 text-[10px] font-bold text-slate-600"
            style={{
              gridTemplateColumns: `minmax(120px, 160px) repeat(${validCols.length}, minmax(65px, 1fr))`
            }}
          >
            <div className="text-[10px] text-slate-400 font-mono self-end pb-1">Feature</div>
            {validCols.map((col, idx) => (
              <div
                key={idx}
                className="text-center font-bold text-slate-800 text-[10px] sm:text-[11px] leading-tight px-1 py-1 flex items-center justify-center min-h-[42px] break-words"
                title={col.replace(/_/g, ' ')}
              >
                {col.replace(/_/g, ' ')}
              </div>
            ))}
          </div>

          {/* Matrix Rows with Full Column Names */}
          <div className="space-y-1 pt-1.5">
            {matrix.map((rowVals, rowIdx) => {
              const rowCol = validCols[rowIdx]
              return (
                <div
                  key={rowIdx}
                  className="grid gap-1 items-center"
                  style={{
                    gridTemplateColumns: `minmax(120px, 160px) repeat(${validCols.length}, minmax(65px, 1fr))`
                  }}
                >
                  {/* Row Label */}
                  <div
                    className="text-[11px] font-bold text-slate-800 leading-tight pr-2"
                    title={rowCol.replace(/_/g, ' ')}
                  >
                    {rowCol.replace(/_/g, ' ')}
                  </div>

                  {/* Cell Blocks */}
                  {rowVals.map((val, colIdx) => {
                    const colB = validCols[colIdx]
                    const isHovered = hoveredCell && hoveredCell.colA === rowCol && hoveredCell.colB === colB
                    return (
                      <button
                        key={colIdx}
                        type="button"
                        onClick={() => {
                          if (onSelectPair) {
                            onSelectPair({ colA: rowCol, colB, val })
                          }
                        }}
                        onMouseEnter={() => setHoveredCell({ colA: rowCol, colB, val })}
                        onMouseLeave={() => setHoveredCell(null)}
                        className={`
                          h-8 sm:h-9 flex items-center justify-center rounded-lg text-[10px] font-mono transition-transform cursor-pointer
                          ${getCellColor(val)}
                          ${isHovered ? 'scale-105 ring-2 ring-blue-600 z-10 shadow-xs' : 'hover:scale-102'}
                        `}
                        title={`${rowCol.replace(/_/g, ' ')} × ${colB.replace(/_/g, ' ')}: r = ${typeof val === 'number' ? val.toFixed(3) : val}`}
                      >
                        {formatR(val)}
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* 3. Dynamic Cell Inspector / Metric Pill */}
      <div className="min-h-[28px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] flex items-center justify-between">
        {hoveredCell ? (
          <div className="flex items-center gap-1.5 truncate">
            <Activity className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
            <span className="font-bold text-slate-900 truncate">
              {hoveredCell.colA.replace(/_/g, ' ')} × {hoveredCell.colB.replace(/_/g, ' ')}:
            </span>
            <span className={`font-mono font-extrabold ${hoveredCell.val > 0.25 ? 'text-rose-600' : hoveredCell.val < -0.1 ? 'text-teal-700' : 'text-slate-800'}`}>
              r = {formatR(hoveredCell.val)}
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full text-slate-500 font-medium">
            <span className="truncate">Hover cell to inspect</span>
            {strongestPair && (
              <span className="font-mono text-[10px] font-bold text-slate-700 truncate ml-2">
                Top |r|: <strong>{strongestPair.colA.replace(/_/g, ' ').slice(0, 8)} × {strongestPair.colB.replace(/_/g, ' ').slice(0, 8)}</strong> ({formatR(strongestPair.r)})
              </span>
            )}
          </div>
        )}
      </div>

      {/* 4. Viva Findings & Insights Notes */}
      {(findingText || insightText) && (
        <div className="space-y-2 pt-1 border-t border-slate-100">
          {findingText && (
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-950 leading-relaxed">
              <span className="font-black text-amber-800 uppercase tracking-wider text-[10px] mr-1.5 block sm:inline">
                FINDING:
              </span>
              <span>{findingText}</span>
            </div>
          )}

          {insightText && (
            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-950 leading-relaxed">
              <span className="font-black text-blue-800 uppercase tracking-wider text-[10px] mr-1.5 block sm:inline">
                INSIGHT:
              </span>
              <span>{insightText}</span>
            </div>
          )}
        </div>
      )}

      {/* 5. Footer Columns List */}
      <div className="pt-1 text-[10px] font-mono text-slate-400 flex flex-wrap gap-1">
        <span className="font-bold text-slate-500">Columns:</span>
        {validCols.map((c, i) => (
          <span key={i} className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 font-medium">
            {c}
          </span>
        ))}
      </div>
    </div>
  )
}
