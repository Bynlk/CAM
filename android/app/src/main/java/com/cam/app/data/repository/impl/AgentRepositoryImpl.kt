package com.cam.app.data.repository.impl

import com.cam.app.data.local.AgentDao
import com.cam.app.data.local.AgentEntity
import com.cam.app.data.remote.ApiService
import com.cam.app.data.remote.dto.RegisterAgentRequest
import com.cam.app.data.repository.AgentRepository
import com.cam.app.domain.model.Agent
import com.cam.app.domain.model.AgentStatus
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import android.util.Log
import javax.inject.Inject

private const val TAG = "AgentRepository"

class AgentRepositoryImpl @Inject constructor(
    private val agentDao: AgentDao,
    private val apiService: ApiService
) : AgentRepository {

    override fun getAgents(): Flow<List<Agent>> =
        agentDao.getAllAgents().map { entities -> entities.map { it.toDomain() } }

    override fun getAgentsByStatus(status: AgentStatus): Flow<List<Agent>> =
        agentDao.getAgentsByStatus(status.name).map { entities -> entities.map { it.toDomain() } }

    override suspend fun getAgent(id: String): Agent? =
        agentDao.getAgentById(id)?.toDomain()

    override suspend fun refreshAgents() {
        try {
            val response = apiService.getAgents()
            if (response.isSuccessful) {
                val agents = response.body()?.agents?.map { dto ->
                    AgentEntity(
                        id = dto.id,
                        name = dto.name,
                        status = dto.status,
                        projectPath = dto.projectPath,
                        lastHeartbeat = dto.lastHeartbeat,
                        createdAt = dto.createdAt ?: System.currentTimeMillis(),
                        updatedAt = dto.updatedAt ?: System.currentTimeMillis()
                    )
                } ?: emptyList()
                agentDao.insertAgents(agents)
            }
        } catch (e: Exception) {
            Log.w(TAG, "Failed to refresh agents from server", e)
        }
    }

    override suspend fun registerAgent(id: String, name: String, projectPath: String?) {
        try {
            apiService.registerAgent(RegisterAgentRequest(id, name, projectPath))
        } catch (e: Exception) {
            Log.w(TAG, "Failed to register agent $id", e)
        }
    }

    private fun AgentEntity.toDomain() = Agent(
        id = id,
        name = name,
        status = try { AgentStatus.valueOf(status) } catch (_: Exception) { AgentStatus.IDLE },
        projectPath = projectPath,
        lastHeartbeat = lastHeartbeat,
        createdAt = createdAt
    )
}
