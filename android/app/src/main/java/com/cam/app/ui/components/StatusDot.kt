package com.cam.app.ui.components

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.cam.app.domain.model.AgentStatus
import com.cam.app.ui.theme.StatusColors

@Composable
fun StatusDot(
    status: AgentStatus,
    size: Dp = 12.dp,
    modifier: Modifier = Modifier
) {
    val color = when (status) {
        AgentStatus.IDLE -> StatusColors.Idle
        AgentStatus.RUNNING -> StatusColors.Running
        AgentStatus.RETRYING -> StatusColors.Retrying
        AgentStatus.COMPLETED -> StatusColors.Completed
        AgentStatus.ERROR -> StatusColors.Error
    }

    val alpha = if (status == AgentStatus.RUNNING || status == AgentStatus.RETRYING) {
        val infiniteTransition = rememberInfiniteTransition(label = "status")
        val animatedAlpha by infiniteTransition.animateFloat(
            initialValue = if (status == AgentStatus.RUNNING) 0.3f else 1f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = if (status == AgentStatus.RETRYING) 300 else 1500),
                repeatMode = RepeatMode.Reverse
            ),
            label = "alpha"
        )
        animatedAlpha
    } else {
        1f
    }

    Canvas(modifier = modifier.size(size)) {
        drawCircle(
            color = color.copy(alpha = alpha),
            radius = this.size.minDimension / 2
        )
    }
}
