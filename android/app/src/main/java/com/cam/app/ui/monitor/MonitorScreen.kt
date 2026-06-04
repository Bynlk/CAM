package com.cam.app.ui.monitor

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.hilt.navigation.compose.hiltViewModel
import com.cam.app.domain.model.Message
import com.cam.app.ui.components.AgentSidebar
import com.cam.app.ui.components.MessageBubble
import com.cam.app.ui.components.ThinkingBlock
import com.cam.app.ui.components.ToolCallCard
import com.cam.app.ui.components.ToolResultCard
import com.cam.app.ui.dashboard.DashboardViewModel
import kotlinx.coroutines.launch
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.NavController

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MonitorScreen(
    agentId: String,
    onBack: () -> Unit,
    navController: NavController,
    monitorViewModel: MonitorViewModel = hiltViewModel(),
    dashboardViewModel: DashboardViewModel = hiltViewModel(navController.getBackStackEntry("dashboard"))
) {
    val messages by monitorViewModel.messages.collectAsState()
    val agent by monitorViewModel.agent.collectAsState()
    val agents by dashboardViewModel.agents.collectAsState()
    val listState = rememberLazyListState()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()

    // Auto-scroll to bottom when new messages arrive
    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.lastIndex)
        }
    }

    AgentSidebar(
        agents = agents,
        currentAgentId = agentId,
        onAgentSelected = { selectedAgentId ->
            navController.navigate("monitor/$selectedAgentId") {
                popUpTo("monitor/$agentId") { inclusive = true }
            }
        },
        drawerState = drawerState
    ) {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = {
                        Column {
                            Text(agent?.name ?: "Monitor")
                            Text(
                                text = agent?.status?.name ?: "",
                                style = MaterialTheme.typography.labelSmall
                            )
                        }
                    },
                    navigationIcon = {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                        }
                    },
                    actions = {
                        IconButton(onClick = { scope.launch { drawerState.open() } }) {
                            Icon(Icons.Default.Menu, contentDescription = "Agents")
                        }
                    }
                )
            }
        ) { padding ->
            if (messages.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Waiting for messages...",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            } else {
                MessageList(
                    messages = messages,
                    listState = listState,
                    modifier = Modifier.padding(padding)
                )
            }
        }
    }
}

@Composable
private fun MessageList(
    messages: List<Message>,
    listState: LazyListState,
    modifier: Modifier = Modifier
) {
    LazyColumn(
        state = listState,
        modifier = modifier.fillMaxWidth()
    ) {
        items(messages, key = { it.id }) { message ->
            when (message.eventType) {
                "text_delta" -> MessageBubble(message = message)
                "thinking_start", "thinking_delta", "thinking_end" -> {
                    ThinkingBlock(
                        content = message.content,
                        isThinking = message.eventType != "thinking_end"
                    )
                }
                "tool_use" -> ToolCallCard(
                    toolName = message.toolName,
                    toolInput = message.toolInput
                )
                "tool_result" -> ToolResultCard(
                    toolName = message.toolName,
                    toolResult = message.toolResult
                )
                "error" -> MessageBubble(message = message)
                else -> MessageBubble(message = message)
            }
        }
    }
}
