package com.aaideas.launcher.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aaideas.launcher.R
import com.aaideas.launcher.data.GlassIcon

/** An app whose notifications the island showed: its pop-ups are switched off in its Android settings. */
class DoubleApp(val pkg: String, val label: String, val icon: GlassIcon?, val color: Int?, val fixed: Boolean)

/**
 * «Убрать двойные уведомления»: Android lets no app hide another app's heads-up pop-ups, so a
 * notification shows twice (in the island and at the top). This page explains it in one card
 * and lists the apps the island has shown; each one opens that app's notification page.
 */
@Composable
fun DoublesOverlay(apps: List<DoubleApp>, access: Boolean, onOpen: (String) -> Unit, onAccess: () -> Unit, onBack: () -> Unit) = FrostedPage(solid = true) { DoublesPage(apps, access, onOpen, onAccess, onBack) }

@Composable
private fun DoublesPage(apps: List<DoubleApp>, access: Boolean, onOpen: (String) -> Unit, onAccess: () -> Unit, onBack: () -> Unit) {
    val ink = LocalInk.current
    Column(
        Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = SIDE).padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Box(Modifier.fillMaxWidth().padding(top = 10.dp).height(48.dp), contentAlignment = Alignment.Center) {
            Box(
                Modifier.align(Alignment.CenterStart).size(46.dp).glass(CircleShape, extraWhite = 0.12f)
                    .clickable(MutableInteractionSource(), null, onClick = onBack),
                contentAlignment = Alignment.Center,
            ) { GlyphIcon(Glyphs.Back, ink.text, 22.dp) }
            Text(
                stringResource(R.string.doubles_header), color = ink.text, fontSize = 22.sp, fontWeight = FontWeight.SemiBold,
                maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(horizontal = 56.dp),
            )
        }

        Card(stringResource(R.string.doubles_how)) {
            Text(stringResource(R.string.doubles_hint), color = ink.text, fontSize = 15.sp, lineHeight = 21.sp, modifier = Modifier.padding(horizontal = 18.dp, vertical = 8.dp))
            Sep()
            Text(stringResource(R.string.doubles_realme), color = ink.text.copy(alpha = 0.75f), fontSize = 14.sp, lineHeight = 20.sp, modifier = Modifier.padding(horizontal = 18.dp, vertical = 8.dp))
        }

        Card(stringResource(R.string.doubles_apps)) {
            when {
                !access -> {
                    Text(stringResource(R.string.doubles_no_access), color = ink.text.copy(alpha = 0.75f), fontSize = 14.sp, modifier = Modifier.padding(horizontal = 18.dp, vertical = 8.dp))
                    Sep()
                    MenuRow(Glyphs.Info, stringResource(R.string.access_row), ink.text, onAccess, trailing = stringResource(R.string.off))
                }
                apps.isEmpty() -> Text(
                    stringResource(R.string.doubles_empty), color = ink.text.copy(alpha = 0.75f), fontSize = 14.sp,
                    modifier = Modifier.padding(horizontal = 18.dp, vertical = 8.dp),
                )
                else -> apps.forEachIndexed { i, app ->
                    if (i > 0) Sep()
                    Row(
                        Modifier.fillMaxWidth().clickable { onOpen(app.pkg) }.padding(horizontal = 18.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        GlassAppIcon(app.icon, app.label, 40.dp, app.color, pkg = app.pkg)
                        Column(Modifier.weight(1f)) {
                            Text(app.label, color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            if (app.fixed) Text(stringResource(R.string.doubles_checked), color = ink.text.copy(alpha = 0.65f), fontSize = 13.sp)
                        }
                        if (app.fixed) GlyphIcon(Glyphs.Check, ink.text, 20.dp)
                        GlassButton(stringResource(R.string.doubles_open), { onOpen(app.pkg) }, strong = !app.fixed)
                    }
                }
            }
        }
    }
}
