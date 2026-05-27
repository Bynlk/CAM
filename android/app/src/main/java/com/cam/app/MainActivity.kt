package com.cam.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.cam.app.ui.dashboard.DashboardScreen
import com.cam.app.ui.settings.SettingsScreen
import com.cam.app.ui.theme.CamTheme
import com.cam.app.util.PreferencesManager
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var preferencesManager: PreferencesManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            CamTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = androidx.compose.material3.MaterialTheme.colorScheme.background
                ) {
                    CamNavHost(preferencesManager)
                }
            }
        }
    }
}

@Composable
fun CamNavHost(preferencesManager: PreferencesManager) {
    val navController = rememberNavController()
    val startDestination = if (preferencesManager.token.isEmpty()) "settings" else "dashboard"

    NavHost(navController = navController, startDestination = startDestination) {
        composable("dashboard") {
            DashboardScreen(
                onAgentClick = { agentId ->
                    navController.navigate("monitor/$agentId")
                }
            )
        }
        composable("settings") {
            SettingsScreen(
                preferencesManager = preferencesManager,
                onSaved = {
                    navController.navigate("dashboard") {
                        popUpTo("settings") { inclusive = true }
                    }
                }
            )
        }
        composable("monitor/{agentId}") { backStackEntry ->
            val agentId = backStackEntry.arguments?.getString("agentId") ?: return@composable
            com.cam.app.ui.monitor.MonitorScreen(
                agentId = agentId,
                onBack = { navController.popBackStack() }
            )
        }
    }
}
