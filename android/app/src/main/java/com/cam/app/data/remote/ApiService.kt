package com.cam.app.data.remote

import com.cam.app.data.remote.dto.AgentDto
import com.cam.app.data.remote.dto.AgentListResponse
import com.cam.app.data.remote.dto.MessageListResponse
import com.cam.app.data.remote.dto.RegisterAgentRequest
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

interface ApiService {
    @POST("api/agents/register")
    suspend fun registerAgent(@Body request: RegisterAgentRequest): Response<AgentDto>

    @POST("api/devices/register")
    suspend fun registerDevice(@Body request: Map<String, String>): Response<Unit>

    @GET("api/agents")
    suspend fun getAgents(
        @Query("status") status: String? = null,
        @Query("limit") limit: Int = 20,
        @Query("offset") offset: Int = 0
    ): Response<AgentListResponse>

    @GET("api/agents/{id}")
    suspend fun getAgent(@Path("id") id: String): Response<AgentDto>

    @GET("api/agents/{id}/messages")
    suspend fun getMessages(
        @Path("id") id: String,
        @Query("before") before: Long? = null,
        @Query("limit") limit: Int = 50
    ): Response<MessageListResponse>

    @POST("api/agents/{id}/heartbeat")
    suspend fun heartbeat(@Path("id") id: String): Response<Unit>
}
