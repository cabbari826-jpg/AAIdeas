package com.aaideas.launcher.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aaideas.launcher.R
import com.aaideas.launcher.data.Bench
import java.util.Locale

@Composable
fun benchModeName(m: Bench.Mode): String = stringResource(
    when (m) { Bench.Mode.LIQUID -> R.string.liquid; Bench.Mode.PLAIN -> R.string.bench_plain; Bench.Mode.OFF -> R.string.bench_off },
)

/** While the check runs: a small pill at the bottom saying which run it is. Touches are ignored. */
@Composable
fun BenchProgress(step: Int, total: Int, phase: Bench.Phase) {
    val ink = LocalInk.current
    Box(Modifier.fillMaxSize().navigationBarsPadding().padding(bottom = 120.dp), contentAlignment = Alignment.BottomCenter) {
        Text(
            stringResource(R.string.bench_progress, step, total, benchModeName(phase.mode), phase.hz),
            color = ink.text, fontSize = 15.sp, fontWeight = FontWeight.Medium,
            modifier = Modifier.glass(RoundedCornerShape(24.dp), extraWhite = 0.25f).padding(horizontal = 20.dp, vertical = 12.dp),
        )
    }
}

/** The results: one row per run, the same columns for each, and a plain-words verdict. */
@Composable
fun BenchResultOverlay(results: List<Bench.Result>, charging: Boolean, onShare: () -> Unit, onClose: () -> Unit) {
    val ink = LocalInk.current
    Veil(onClose)
    Box(Modifier.fillMaxSize().padding(horizontal = SIDE), contentAlignment = Alignment.Center) {
        Column(Modifier.fillMaxWidth().glass(RoundedCornerShape(28.dp), extraWhite = 0.3f).padding(20.dp)) {
            Text(stringResource(R.string.bench_title), color = ink.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(14.dp))
            val head = ink.text.copy(alpha = 0.7f)
            Row(Modifier.fillMaxWidth()) {
                Cell("", 2.2f, head, start = true)
                Cell(stringResource(R.string.bench_fps), 1f, head)
                Cell(stringResource(R.string.bench_frame), 1f, head)
                Cell(stringResource(R.string.bench_jank), 1f, head)
                Cell(stringResource(R.string.bench_ma), 1f, head)
            }
            for (r in results) {
                Spacer(Modifier.height(10.dp))
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Cell("${benchModeName(r.phase.mode)}\n${r.phase.hz} ${stringResource(R.string.hz)}", 2.2f, ink.text, start = true)
                    Cell("%.0f".format(Locale.US, r.fps), 1f, ink.text)
                    Cell("%.1f".format(Locale.US, r.p95), 1f, ink.text)
                    Cell("%.1f%%".format(Locale.US, r.jankPct), 1f, if (r.jankPct > 5) Color(0xFFFF453A) else ink.text)
                    Cell(r.milliamps?.toString() ?: "—", 1f, ink.text)
                }
            }
            Spacer(Modifier.height(14.dp))
            Text(verdict(results), color = ink.text, fontSize = 14.sp)
            if (charging) {
                Spacer(Modifier.height(6.dp))
                Text(stringResource(R.string.bench_charging), color = ink.text.copy(alpha = 0.75f), fontSize = 13.sp)
            }
            Spacer(Modifier.height(16.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                GlassButton(stringResource(R.string.bench_share), onShare, Modifier.weight(1f))
                GlassButton(stringResource(R.string.bench_done), onClose, Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.Cell(text: String, w: Float, color: Color, start: Boolean = false) {
    Text(
        text, color = color, fontSize = 13.sp, fontWeight = if (start) FontWeight.Medium else FontWeight.Normal,
        textAlign = if (start) TextAlign.Start else TextAlign.End, modifier = Modifier.weight(w), lineHeight = 16.sp,
    )
}

@Composable
private fun verdict(results: List<Bench.Result>): String {
    val liquid = results.firstOrNull { it.phase.mode == Bench.Mode.LIQUID } ?: return ""
    val plain = results.firstOrNull { it.phase.mode == Bench.Mode.PLAIN && it.phase.hz == liquid.phase.hz } ?: return ""
    val extraMa = if (liquid.milliamps != null && plain.milliamps != null) liquid.milliamps - plain.milliamps else null
    val smooth = liquid.jankPct <= plain.jankPct + 2.0
    return stringResource(
        if (smooth) R.string.bench_verdict_ok else R.string.bench_verdict_slow,
        extraMa?.let { (if (it >= 0) "+" else "") + it + " mA" } ?: "—",
    )
}
