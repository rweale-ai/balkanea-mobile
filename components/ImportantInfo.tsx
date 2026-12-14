import React, { useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLang } from '../lib/i18n'
import { Colors, Spacing, Radius, Typography } from '../constants/theme'
import type { HotelImportantInfo } from '../lib/types'

// The hotel's "important information" (RateHawk /hotel/info/:
// metapolicy_struct + metapolicy_extra_info + check-in/out times).
// RateHawk requires it to be shown before booking (certification feedback
// 2026-12-11, point 4). Category, type and unit labels are translated; the
// hotel's own notes come from RateHawk in English and are shown as-is.

// Order of the metapolicy_struct lists, most booking-relevant first.
const CATEGORIES = ['deposit', 'add_fee', 'check_in_check_out', 'meal', 'children_meal', 'children', 'extra_bed', 'cot', 'internet', 'parking', 'pets', 'shuttle']
const COLLAPSED_LINES = 4

function humanize(s: string): string {
  return s.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
}

function policyLines(policies: Record<string, any> | null, t: ReturnType<typeof useLang>['t']): string[] {
  if (!policies) return []
  const ii = t.importantInfo
  const typeLabel = (v?: string) => (v && v !== 'unspecified' ? ii.types[v] ?? humanize(v) : '')
  const lines: string[] = []
  for (const cat of CATEGORIES) {
    const items = policies[cat]
    if (!Array.isArray(items)) continue
    for (const it of items) {
      if (!it || typeof it !== 'object') continue
      const subtype = typeLabel(it.deposit_type || it.fee_type || it.check_in_check_out_type || it.meal_type || it.shuttle_type || it.work_area)
      const parts: string[] = [subtype ? `${ii.categories[cat] ?? humanize(cat)} (${subtype.toLowerCase()})` : (ii.categories[cat] ?? humanize(cat))]
      if (it.age_start != null && it.age_end != null) parts.push(ii.ages.replace('{{from}}', String(it.age_start)).replace('{{to}}', String(it.age_end)))
      const price = parseFloat(it.price)
      if (it.inclusion === 'included') {
        parts.push(ii.included)
      } else if (Number.isFinite(price) && price > 0) {
        const amount = it.pricing_method === 'percent' ? `${price}%` : `${price} ${it.currency || ''}`.trim()
        const unit = it.price_unit && it.price_unit !== 'unspecified' ? ii.units[it.price_unit] ?? humanize(it.price_unit).toLowerCase() : ''
        const method = it.payment_type && it.payment_type !== 'unspecified' ? ii.types[it.payment_type] ?? it.payment_type : ''
        parts.push([amount, unit, method ? `(${method})` : ''].filter(Boolean).join(' '))
      } else if (Number.isFinite(price) && price === 0) {
        parts.push(ii.free)
      } else if (it.inclusion === 'not_included') {
        parts.push(ii.notIncluded)
      }
      lines.push(parts.join(' · '))
    }
  }
  const ns = policies.no_show
  if (ns && ns.availability === 'available' && ns.time) lines.push(ii.noShowAfter.replace('{{time}}', String(ns.time).slice(0, 5)))
  if (policies.visa?.visa_support === 'support_enable') lines.push(ii.visaSupport)
  return lines
}

export default function ImportantInfo({ info }: { info: HotelImportantInfo }) {
  const { t } = useLang()
  const [expanded, setExpanded] = useState(false)
  const ii = t.importantInfo

  const times = [
    info.check_in_time ? ii.checkIn.replace('{{time}}', info.check_in_time) : '',
    info.check_out_time ? ii.checkOut.replace('{{time}}', info.check_out_time) : '',
  ].filter(Boolean)
  const lines = policyLines(info.policies, t)
  const notes = info.extra_info ? info.extra_info.split('\n') : []
  if (times.length === 0 && lines.length === 0 && notes.length === 0) return null

  const total = lines.length + notes.length
  const canExpand = total > COLLAPSED_LINES
  const shownLines = expanded ? lines : lines.slice(0, COLLAPSED_LINES)
  const shownNotes = expanded ? notes : notes.slice(0, Math.max(0, COLLAPSED_LINES - shownLines.length))

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons name="information-circle" size={17} color={Colors.primary} />
        <Text style={styles.title}>{ii.title}</Text>
      </View>
      {times.length > 0 && <Text style={styles.times}>{times.join(' · ')}</Text>}
      {shownLines.length > 0 && (
        <View style={styles.section}>
          {shownLines.map((l, i) => (
            <Text key={i} style={styles.line}>• {l}</Text>
          ))}
          <Text style={styles.note}>{ii.paidAtHotel}</Text>
        </View>
      )}
      {shownNotes.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.subTitle}>{ii.hotelNotes}</Text>
          {shownNotes.map((l, i) => (
            <Text key={i} style={styles.line}>{l}</Text>
          ))}
        </View>
      )}
      {canExpand && (
        <TouchableOpacity onPress={() => setExpanded(e => !e)} style={styles.moreBtn} activeOpacity={0.7}>
          <Text style={styles.moreText}>{expanded ? ii.showLess : ii.showMore}</Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={Colors.primary} />
        </TouchableOpacity>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    ...Typography.h3,
    color: Colors.text,
  },
  times: {
    ...Typography.caption,
    color: Colors.text,
    fontWeight: '700',
    marginTop: Spacing.sm,
  },
  section: {
    marginTop: Spacing.sm,
    gap: 3,
  },
  subTitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '700',
  },
  line: {
    ...Typography.caption,
    color: Colors.text,
    lineHeight: 18,
  },
  note: {
    ...Typography.caption,
    color: Colors.textLight,
    fontSize: 11,
    marginTop: 2,
  },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: Spacing.sm,
    alignSelf: 'flex-start',
  },
  moreText: {
    ...Typography.caption,
    color: Colors.primary,
    fontWeight: '800',
  },
})
