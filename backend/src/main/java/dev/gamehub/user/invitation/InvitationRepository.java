package dev.gamehub.user.invitation;

import dev.gamehub.user.account.AccountRole;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface InvitationRepository extends Repository<Invitation, UUID> {

    void save(Invitation invitation);

    @Query("""
            select invitation from Invitation invitation
            where invitation.useCount < invitation.maxUses and invitation.expiresAt > :now
            order by invitation.createdAt desc""")
    List<Invitation> findOpen(Instant now);

    @Query("""
            select count(invitation) > 0 from Invitation invitation
            where invitation.codeHash = :codeHash and invitation.useCount < invitation.maxUses
                and invitation.expiresAt > :now""")
    boolean isOpen(String codeHash, Instant now);

    @Query("select invitation.role from Invitation invitation where invitation.codeHash = :codeHash")
    AccountRole getRole(String codeHash);

    /** Of several requests at the same time, only as many get a 1 as there are uses left. */
    @Modifying
    @Query("""
            update Invitation invitation set invitation.useCount = invitation.useCount + 1
            where invitation.codeHash = :codeHash and invitation.useCount < invitation.maxUses
                and invitation.expiresAt > :now""")
    int claim(String codeHash, Instant now);

    @Modifying
    @Query("""
            update Invitation invitation set invitation.useCount = invitation.useCount - 1
            where invitation.codeHash = :codeHash""")
    void release(String codeHash);

    /** The one for a group stays until it expires, because another request may still give its use back. */
    @Modifying
    @Query("delete from Invitation invitation where invitation.codeHash = :codeHash and invitation.maxUses = 1")
    void deleteIfForOnePerson(String codeHash);

    /** Returns 0 if there was nothing left to revoke. */
    @Modifying
    @Query("""
            delete from Invitation invitation
            where invitation.id = :id and invitation.useCount < invitation.maxUses and invitation.expiresAt > :now""")
    int deleteOpen(UUID id, Instant now);

    @Modifying
    @Query("delete from Invitation invitation where invitation.expiresAt <= :now")
    void deleteExpired(Instant now);
}
