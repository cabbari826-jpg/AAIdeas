package com.aaideas.launcher.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/*
 * One set of parts for every settings page, sheet, menu and dialog (owner, 29.11: «все окна
 * настройки — одним языком»): a plain page, plain cards, the same round back button and title,
 * the same buttons and choices, the same blue for «chosen» and the same blue-violet for the main
 * action. Each screen is built from these, so none can drift from the others.
 */

/** «Chosen» and the main action: one blue everywhere. */
val Accent = Color(0xFF0A84FF)

/** Removing things (uninstall, remove widget): one red, readable on light and dark cards. */
val Danger = Color(0xFFE5484D)

/** The main action's fill: the blue running into violet (the widget sheet's «Добавить»). */
val AccentBrush = Brush.horizontalGradient(listOf(Color(0xFF0A84FF), Color(0xFF5E5CE6)))

/** The colours of plain pages and cards for the current text colour. */
@Composable
fun pageColors(): PageColors = PageColors(LocalInk.current.text.luminance() > 0.5f)

/** Every page's top: the round back button on the left, the title in the middle (one size, one weight). */
@Composable
fun PageHeader(title: String, onBack: () -> Unit) {
    val ink = LocalInk.current
    Box(Modifier.fillMaxWidth().padding(top = 10.dp).height(48.dp), contentAlignment = Alignment.Center) {
        RoundIconButton(Glyphs.Back, onBack, Modifier.align(Alignment.CenterStart))
        Text(
            title, color = ink.text, fontSize = 22.sp, fontWeight = FontWeight.SemiBold,
            maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(horizontal = 56.dp),
        )
    }
}

/** The round button of page headers (back, close): a card-coloured circle with the glyph. */
@Composable
fun RoundIconButton(glyph: androidx.compose.ui.graphics.vector.ImageVector, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val ink = LocalInk.current
    Box(
        modifier.size(46.dp).clip(CircleShape).background(pageColors().card).clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { GlyphIcon(glyph, ink.text, 22.dp) }
}

/** A pill button on plain pages: [primary] = the main action (blue-violet, white text), else quiet grey. */
@Composable
fun PlainButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, primary: Boolean = false, enabled: Boolean = true) {
    val ink = LocalInk.current
    val a = if (enabled) 1f else 0.45f
    Box(
        modifier.height(46.dp).clip(RoundedCornerShape(23.dp))
            .then(if (primary) Modifier.background(AccentBrush, alpha = a) else Modifier.background(ink.text.copy(alpha = 0.07f)))
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text, color = (if (primary) Color.White else ink.text).copy(alpha = a), fontSize = 15.sp,
            fontWeight = if (primary) FontWeight.SemiBold else FontWeight.Medium, maxLines = 1,
        )
    }
}

/** One of two to four equal choices: the chosen one filled blue with white text, the others quiet grey. */
@Composable
fun ChoiceButton(text: String, chosen: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    val ink = LocalInk.current
    val a = if (enabled) 1f else 0.45f
    Box(
        modifier.height(44.dp).clip(RoundedCornerShape(22.dp))
            .background(if (chosen) Accent.copy(alpha = a) else ink.text.copy(alpha = 0.07f))
            .clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text, color = (if (chosen) Color.White else ink.text).copy(alpha = a), fontSize = 15.sp,
            fontWeight = if (chosen) FontWeight.SemiBold else FontWeight.Medium, maxLines = 1,
        )
    }
}

/**
 * A menu or dialog panel over the home screen: the same plain card as on the settings pages
 * (not glass, so it reads the same on any wallpaper), and the parts inside take the plain look.
 */
@Composable
fun PlainPanel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(30.dp)).background(pageColors().card)) {
        CompositionLocalProvider(LocalSolidPage provides true) { content() }
    }
}

/** A dialog: dimmed home screen, a plain card in the middle with a title, text and buttons. */
@Composable
fun PlainDialog(onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Scrim(onDismiss)
    Box(Modifier.fillMaxSize().padding(horizontal = SIDE), contentAlignment = Alignment.Center) {
        PlainPanel(Modifier.clickable(MutableInteractionSource(), null) { }) {
            Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(14.dp), content = content)
        }
    }
}

/** The dimming behind menus, dialogs and sheets: the usual dark scrim; a tap on it closes. */
@Composable
fun Scrim(onDismiss: () -> Unit) {
    Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.38f)).clickable(MutableInteractionSource(), null, onClick = onDismiss))
}

/**
 * The launcher's text font: Inter (SIL OFL 1.1, credited in About), the text cut, one variable
 * file holding every weight; Latin with Azerbaijani letters and Cyrillic only, to stay small.
 */
@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
val UiFont = androidx.compose.ui.text.font.FontFamily(
    listOf(300, 400, 500, 600, 700, 800).map { w ->
        androidx.compose.ui.text.font.Font(
            com.aaideas.launcher.R.font.ui_inter, FontWeight(w),
            variationSettings = androidx.compose.ui.text.font.FontVariation.Settings(androidx.compose.ui.text.font.FontVariation.weight(w)),
        )
    },
)

/** Everything inside writes in [UiFont] unless a text names its own font (the clock does). */
@Composable
fun WithUiFont(content: @Composable () -> Unit) {
    CompositionLocalProvider(
        androidx.compose.material3.LocalTextStyle provides androidx.compose.material3.LocalTextStyle.current.copy(fontFamily = UiFont),
        content = content,
    )
}
