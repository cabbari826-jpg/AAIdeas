package com.aaideas.launcher.data

/**
 * Lays out the home pages: 4 columns × 5 rows each. Page 0 starts with the clock (two rows).
 * On every page the widgets go first, each in the first free spot that fits (left to right,
 * top to bottom), and the app icons fill the cells that are left, in order. A widget that no
 * longer fits on its page moves to the next one. Pure, so it can be tested.
 */
object HomeGrid {
    const val COLS = 4
    const val ROWS = 5
    const val CLOCK_ROWS = 2

    sealed interface Item { val col: Int; val row: Int; val w: Int; val h: Int }
    data class Clock(override val col: Int, override val row: Int, override val w: Int, override val h: Int) : Item
    data class App(val app: AppEntry, override val col: Int, override val row: Int) : Item { override val w = 1; override val h = 1 }
    data class Widget(val widget: PlacedWidget, override val col: Int, override val row: Int, override val w: Int, override val h: Int) : Item

    /** [clockRows]: rows the clock takes on page 0 (2 normally, up to 4 for a huge clock). */
    fun pack(apps: List<AppEntry>, widgets: List<PlacedWidget>, clockRows: Int = CLOCK_ROWS): List<List<Item>> {
        val pages = ArrayList<List<Item>>()
        val byPage = widgets.groupBy { it.page.coerceAtLeast(0) }
        val lastWidgetPage = byPage.keys.maxOrNull() ?: 0
        var carry = emptyList<PlacedWidget>()
        var next = 0
        var p = 0
        while (p < 50) {
            val used = Array(ROWS) { BooleanArray(COLS) }
            val items = ArrayList<Item>()
            if (p == 0) {
                items += Clock(0, 0, COLS, clockRows)
                for (r in 0 until clockRows) used[r].fill(true)
            }
            val left = ArrayList<PlacedWidget>()
            // Widgets the owner dropped somewhere take their spot first, if it is free.
            val mine = byPage[p].orEmpty()
            val pinned = HashSet<PlacedWidget>()
            for (w in mine) {
                if (w.at < 0) continue
                val c = (w.at % COLS).coerceIn(0, COLS - w.size.w); val r = (w.at / COLS).coerceIn(0, ROWS - w.size.h)
                var ok = true
                loop@ for (y in r until r + w.size.h) for (x in c until c + w.size.w) if (used[y][x]) { ok = false; break@loop }
                if (!ok) continue
                for (y in r until r + w.size.h) for (x in c until c + w.size.w) used[y][x] = true
                items += Widget(w, c, r, w.size.w, w.size.h); pinned += w
            }
            for (w in carry + mine.filter { it !in pinned }) {
                val spot = fit(used, w.size.w, w.size.h)
                if (spot == null) { left += w; continue }
                val (c, r) = spot
                for (y in r until r + w.size.h) for (x in c until c + w.size.w) used[y][x] = true
                items += Widget(w, c, r, w.size.w, w.size.h)
            }
            carry = left
            for (r in 0 until ROWS) for (c in 0 until COLS) {
                if (!used[r][c] && next < apps.size) { items += App(apps[next++], c, r); used[r][c] = true }
            }
            pages += items
            p++
            if (next >= apps.size && carry.isEmpty() && p > lastWidgetPage) break
        }
        return pages
    }

    private fun fit(used: Array<BooleanArray>, w: Int, h: Int): Pair<Int, Int>? {
        // Widgets keep to even columns so they line up with each other (2×2 left or right half).
        for (r in 0..ROWS - h) for (c in 0..COLS - w step 2) {
            var ok = true
            loop@ for (y in r until r + h) for (x in c until c + w) if (used[y][x]) { ok = false; break@loop }
            if (ok) return c to r
        }
        return null
    }

    /** The page a widget is actually shown on (it may have moved on when its page was full). */
    fun pageOf(pages: List<List<Item>>, id: Int): Int =
        pages.indexOfFirst { page -> page.any { it is Widget && id in it.widget.members } }
}
